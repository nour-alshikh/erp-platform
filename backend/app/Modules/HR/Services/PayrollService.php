<?php

namespace App\Modules\HR\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Models\Company;
use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\Accounting\Repositories\Interfaces\BankRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\VoucherRepositoryInterface;
use App\Modules\Accounting\Services\AccountingService;
use App\Modules\HR\Models\Employee;
use App\Modules\HR\Models\PayrollItem;
use App\Modules\HR\Models\PayrollRun;
use App\Modules\HR\Repositories\Interfaces\AttendanceRepositoryInterface;
use App\Modules\HR\Repositories\Interfaces\EmployeeRepositoryInterface;
use App\Modules\HR\Repositories\Interfaces\PayrollRunRepositoryInterface;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * A payroll is a draft until it is approved. Salary, absence, insurance, tax and advances are calculated;
 * bonuses, overtime and penalties are added by the user, and the calculated items follow them.
 */
class PayrollService extends BaseService
{
    /** Deductions the company keeps, so they lower the salaries expense instead of being owed to someone. */
    private const LOWER_EXPENSE = ['absence', 'penalty'];

    public function __construct(
        private readonly PayrollRunRepositoryInterface $runs,
        private readonly EmployeeRepositoryInterface $employees,
        private readonly AttendanceRepositoryInterface $attendance,
        private readonly CompanyRepositoryInterface $companies,
        private readonly VoucherRepositoryInterface $vouchers,
        private readonly AccountingService $accounting,
        private readonly BankRepositoryInterface $bank,
    ) {}

    public function list(array $filters = []): LengthAwarePaginator
    {
        return $this->runs->list($filters);
    }

    public function get(int $id): PayrollRun
    {
        return $this->runs->findOrFail($id);
    }

    public function settings(int $companyId): Company
    {
        return $this->companies->findOrFail($companyId);
    }

    public function updateSettings(int $companyId, array $data): Company
    {
        return $this->companies->update($this->settings($companyId), $data);
    }

    // ── Draft ─────────────────────────────────────────────────────────────────

    public function run(int $month, int $year, int $companyId): PayrollRun
    {
        if ($this->runs->forMonthYear($month, $year)) {
            throw ValidationException::withMessages(['month' => __('Payroll for this period already exists.')]);
        }

        return DB::transaction(function () use ($month, $year, $companyId) {
            $run = $this->runs->create([
                'company_id' => $companyId,
                'month'      => $month,
                'year'       => $year,
                'status'     => 'draft',
            ]);
            $this->calculateAll($run);

            return $this->runs->findOrFail($run->id);
        });
    }

    public function recalculate(int $id): PayrollRun
    {
        return $this->changeDraft($id, fn (PayrollRun $run) => $this->calculateAll($run));
    }

    public function addItem(int $id, array $data): PayrollRun
    {
        return $this->changeDraft($id, function (PayrollRun $run) use ($data) {
            $employee = $this->employeeIn($run, $data['employee_id']);
            $category = $data['category'];

            // One advance repayment per salary: a typed amount replaces the last one.
            if ($category === 'advance') {
                $this->runs->items($run, $employee->id)->where('category', 'advance')->each($this->runs->removeItem(...));
            }

            $this->runs->addItem($run, [
                'employee_id' => $employee->id,
                'type'        => PayrollItem::MANUAL[$category]['type'],
                'category'    => $category,
                'is_auto'     => false,
                'description' => $data['description'] ?? PayrollItem::MANUAL[$category]['description'],
                'amount'      => $data['amount'],
            ]);
            $this->calculate($run, $employee);
        });
    }

    public function removeItem(int $id, int $itemId): PayrollRun
    {
        return $this->changeDraft($id, function (PayrollRun $run) use ($itemId) {
            $item = $this->runs->items($run)->find($itemId) ?? throw new ModelNotFoundException();

            if ($item->is_auto) {
                throw ValidationException::withMessages(['item' => __('This amount is calculated and cannot be removed.')]);
            }

            $this->runs->removeItem($item);
            $this->calculate($run, $this->employeeIn($run, $item->employee_id));
        });
    }

    private function changeDraft(int $id, callable $change): PayrollRun
    {
        return DB::transaction(function () use ($id, $change) {
            $change($this->lockDraft($id));

            return $this->runs->findOrFail($id);
        });
    }

    private function lockDraft(int $id): PayrollRun
    {
        $run = $this->runs->lock($id);

        if ($run->status !== 'draft') {
            throw ValidationException::withMessages(['status' => __('This payroll is already approved.')]);
        }

        return $run;
    }

    private function employeeIn(PayrollRun $run, int $employeeId): Employee
    {
        return $this->runs->items($run, $employeeId)->first()?->employee
            ?? throw ValidationException::withMessages(['employee_id' => __('This employee is not in this payroll.')]);
    }

    // ── Calculation ───────────────────────────────────────────────────────────

    private function calculateAll(PayrollRun $run): void
    {
        $employees = $this->employees->allActive();
        $this->runs->removeOtherEmployees($run, $employees->modelKeys());

        foreach ($employees as $employee) {
            $this->calculate($run, $employee);
        }
    }

    /** Replaces the calculated items of one employee. */
    private function calculate(PayrollRun $run, Employee $employee): void
    {
        $this->runs->removeItems($run, ['employee_id' => $employee->id, 'is_auto' => true]);

        $company = $this->companies->findOrFail($run->company_id);
        $manual  = $this->runs->items($run, $employee->id);
        $sum     = fn (string $type) => (int) $manual->where('type', $type)->where('category', '!=', 'advance')->sum('amount');
        $salary  = $employee->base_salary;

        $days    = $company->deduct_absences ? ($this->attendance->absentDays($run->month, $run->year)[$employee->id] ?? 0) : 0;
        $absence = min((int) round($salary * $days / $company->working_days_per_month), $salary);
        $gross   = $salary + $sum('earning') - $absence - $sum('deduction');

        if ($gross < 0) {
            throw ValidationException::withMessages(['amount' => __('The deductions of :name are more than the salary.', ['name' => $employee->name])]);
        }

        $insurance = min(MoneyHelper::percent($salary, $company->social_insurance_rate), $gross);
        $tax       = MoneyHelper::percent($gross - $insurance, $company->payroll_tax_rate);

        $this->addAuto($run, $employee, 'base', 'Base Salary', $salary);
        $this->addAuto($run, $employee, 'absence', "Absence ({$days} days)", $absence);
        $this->addAuto($run, $employee, 'insurance', 'Social insurance', $insurance);
        $this->addAuto($run, $employee, 'tax', 'Payroll tax', $tax);

        // The advance comes last: it can only take what is left of the salary.
        $limit = min($this->vouchers->lockEmployeeAdvance($employee->id), $gross - $insurance - $tax);
        $typed = $manual->firstWhere('category', 'advance');

        if (! $typed) {
            $this->addAuto($run, $employee, 'advance', PayrollItem::MANUAL['advance']['description'], max($limit, 0));
        } elseif ($typed->amount > max($limit, 0)) {
            throw ValidationException::withMessages(['amount' => __(
                'At most :amount can be taken from the salary of :name for advances.', ['amount' => MoneyHelper::format(max($limit, 0)), 'name' => $employee->name],
            )]);
        }
    }

    /** The salary is always listed, even when it is zero. */
    private function addAuto(PayrollRun $run, Employee $employee, string $category, string $description, int $amount): void
    {
        if ($amount > 0 || $category === 'base') {
            $this->runs->addItem($run, [
                'employee_id' => $employee->id,
                'type'        => $category === 'base' ? 'earning' : 'deduction',
                'category'    => $category,
                'is_auto'     => true,
                'description' => $description,
                'amount'      => $amount,
            ]);
        }
    }

    // ── Approval ──────────────────────────────────────────────────────────────

    /** Approving means the net salaries are paid, from the cash drawer or the bank. */
    public function approve(int $id, string $paidFrom): PayrollRun
    {
        return DB::transaction(function () use ($id, $paidFrom) {
            $run   = $this->lockDraft($id);
            $items = $this->runs->items($run);

            $this->assertAdvancesStillOwed($items);
            $entry = $this->post($run, $items, $paidFrom);
            $this->runs->update($run, ['status' => 'approved', 'paid_from' => $paidFrom, 'journal_entry_id' => $entry?->id]);

            return $this->runs->findOrFail($id);
        });
    }

    /**
     * Back to a draft, to be corrected and approved again. The advances it took are owed again.
     * The reversing entry has the date of the salaries, so the month only shows what was really paid for it.
     */
    public function cancel(int $id): PayrollRun
    {
        return DB::transaction(function () use ($id) {
            $run = $this->runs->lock($id);

            if ($run->status !== 'approved') {
                throw ValidationException::withMessages(['status' => __('This payroll is not approved.')]);
            }
            if ($run->journal_entry_id) {
                if ($this->bank->lockIsMatched($run->journal_entry_id)) {
                    throw ValidationException::withMessages(['status' => __('This amount is matched with a bank statement. Undo the match first.')]);
                }
                $this->accounting->reverseEntry($run->journal_entry_id, $this->lastDay($run));
            }

            $this->runs->update($run, ['status' => 'draft', 'paid_from' => null, 'journal_entry_id' => null]);

            return $this->runs->findOrFail($id);
        });
    }

    /** An advance may have been cancelled, or taken by another month, after this draft was calculated. */
    private function assertAdvancesStillOwed(Collection $items): void
    {
        foreach ($items->where('category', 'advance')->where('amount', '>', 0)->sortBy('employee_id') as $item) {
            if ($item->amount > $this->vouchers->lockEmployeeAdvance($item->employee_id)) {
                throw ValidationException::withMessages([
                    'advance' => __('The advances of :name have changed. Recalculate this payroll, then approve it.', ['name' => $item->employee?->name]),
                ]);
            }
        }
    }

    private function post(PayrollRun $run, Collection $items, string $paidFrom): ?JournalEntry
    {
        $sum       = fn (string ...$categories) => (int) $items->whereIn('category', $categories)->sum('amount');
        // Each branch carries the salaries of its own employees.
        $expenses  = $items->groupBy(fn (PayrollItem $item) => $item->employee?->branch_id ?? 0)->map(fn (Collection $own) => (int) $own->where('type', 'earning')->sum('amount')
            - (int) $own->whereIn('category', self::LOWER_EXPENSE)->sum('amount'))->all();
        $expense   = array_sum($expenses);
        $insurance = $sum('insurance');
        $tax       = $sum('tax');
        $advances  = $sum('advance');

        return $this->accounting->postAmounts([
            '5020' => $expenses,
            '2030' => -$insurance,
            '2040' => -$tax,
            '1050' => -$advances,
            $paidFrom === 'bank' ? '1015' : '1010' => $insurance + $tax + $advances - $expense,
        ], [
            'date'        => $this->lastDay($run),
            'reference'   => sprintf('PAYROLL-%04d-%02d', $run->year, $run->month),
            'source_type' => 'payroll_run',
            'source_id'   => $run->id,
            'description' => sprintf('Payroll %02d/%04d', $run->month, $run->year),
        ], $run->company_id);
    }

    private function lastDay(PayrollRun $run): string
    {
        return Carbon::create($run->year, $run->month, 1)->endOfMonth()->toDateString();
    }

    // ── Payslip ───────────────────────────────────────────────────────────────

    /** @return array{run: PayrollRun, employee: Employee, company: Company, items: Collection} */
    public function payslip(int $runId, int $employeeId): array
    {
        $run   = $this->runs->findOrFail($runId);
        $items = $this->runs->items($run, $employeeId);

        if ($items->isEmpty()) {
            throw new ModelNotFoundException();
        }

        return [
            'run'      => $run,
            'employee' => $this->employees->findOrFail($employeeId),
            'company'  => $this->companies->findOrFail($run->company_id),
            'items'    => $items,
        ];
    }
}

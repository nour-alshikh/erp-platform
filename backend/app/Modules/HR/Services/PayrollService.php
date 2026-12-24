<?php

namespace App\Modules\HR\Services;

use App\Base\BaseService;
use App\Jobs\HR\GeneratePayslipJob;
use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Services\AccountingService;
use App\Modules\HR\Models\PayrollRun;
use App\Modules\HR\Repositories\Interfaces\EmployeeRepositoryInterface;
use App\Modules\HR\Repositories\Interfaces\PayrollRunRepositoryInterface;
use Carbon\Carbon;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PayrollService extends BaseService
{
    public function __construct(
        private readonly PayrollRunRepositoryInterface $runs,
        private readonly EmployeeRepositoryInterface $employees,
        private readonly AccountingService $accounting,
    ) {}

    public function list(): LengthAwarePaginator
    {
        return $this->runs->paginate();
    }

    public function get(int $id): PayrollRun
    {
        return $this->runs->findOrFail($id);
    }

    public function run(int $month, int $year, int $companyId): PayrollRun
    {
        if ($this->runs->forMonthYear($month, $year)) {
            throw ValidationException::withMessages(['month' => 'Payroll for this period already exists.']);
        }

        $run = $this->runs->create([
            'company_id' => $companyId,
            'month'      => $month,
            'year'       => $year,
            'status'     => 'draft',
        ]);

        foreach ($this->employees->allActive() as $employee) {
            $run->payrollItems()->create([
                'company_id'  => $companyId,
                'employee_id' => $employee->id,
                'type'        => 'earning',
                'description' => 'Base Salary',
                'amount'      => $employee->base_salary,
            ]);
        }

        return $run->fresh(['payrollItems.employee']);
    }

    public function approve(int $id): PayrollRun
    {
        $run = $this->runs->findOrFail($id);

        if ($run->status !== 'draft') {
            throw ValidationException::withMessages(['status' => 'Only draft payrolls can be approved.']);
        }

        return DB::transaction(function () use ($run) {
            $this->postSalaryJournal($run);

            return $this->runs->update($run, ['status' => 'approved']);
        });
    }

    /**
     * Approving payroll means salaries are paid: Dr Salaries Expense / Cr Cash for the net amount.
     */
    private function postSalaryJournal(PayrollRun $run): void
    {
        $items = $run->payrollItems()->get();
        $net   = (int) $items->where('type', 'earning')->sum('amount')
               - (int) $items->where('type', 'deduction')->sum('amount');

        $salaries = Account::where('code', '5020')->first();
        $cash     = Account::where('code', '1010')->first();

        if ($net <= 0 || ! $salaries || ! $cash) {
            return;
        }

        $entry = $this->accounting->createEntry([
            'date'        => Carbon::create($run->year, $run->month, 1)->endOfMonth()->toDateString(),
            'reference'   => sprintf('PAYROLL-%04d-%02d', $run->year, $run->month),
            'source_type' => 'payroll_run',
            'source_id'   => $run->id,
            'description' => sprintf('Payroll %02d/%04d', $run->month, $run->year),
            'lines'       => [
                ['account_id' => $salaries->id, 'debit' => $net, 'credit' => 0],
                ['account_id' => $cash->id,     'debit' => 0,    'credit' => $net],
            ],
        ], $run->company_id);

        $this->accounting->postEntry($entry->id);
    }

    public function dispatchPayslip(int $runId, int $employeeId): void
    {
        GeneratePayslipJob::dispatch($runId, $employeeId);
    }
}

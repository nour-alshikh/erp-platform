<?php

namespace App\Modules\Accounting\Repositories;

use App\Base\BaseRepository;
use App\Models\Company;
use App\Modules\Accounting\Models\ReturnNote;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Accounting\Models\VoucherAllocation;
use App\Modules\Accounting\Repositories\Interfaces\VoucherRepositoryInterface;
use App\Modules\HR\Models\Employee;
use App\Modules\HR\Models\PayrollItem;
use App\Modules\Purchasing\Models\Vendor;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\Invoice;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection as SupportCollection;
use Illuminate\Support\Facades\DB;

class VoucherRepository extends BaseRepository implements VoucherRepositoryInterface
{
    private const PARTIES = ['customer' => Customer::class, 'vendor' => Vendor::class, 'employee' => Employee::class];

    private const RELATIONS = ['party', 'cashAccount', 'counterAccount', 'allocations.invoice', 'allocations.vendorBill', 'returnNote', 'branch'];

    protected const WITH = self::RELATIONS;

    protected const SEARCH = ['number', 'reference', 'notes'];

    protected const FILTERS = ['type', 'party_type', 'party_id', 'method', 'status'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

    protected const SORTS = [
        'number', 'date', 'method', 'status',
        'amount' => 'base_amount',
    ];

    public function __construct(Voucher $model)
    {
        parent::__construct($model);
    }

    protected function applySearch(EloquentBuilder $query, string $like): void
    {
        $query->orWhereHasMorph('party', '*', fn ($q) => $q->where('name', 'like', $like));
    }

    // ── Vouchers ──────────────────────────────────────────────────────────────

    public function findOrFail(int $id): Voucher
    {
        return $this->model->with([...self::RELATIONS, 'company'])->findOrFail($id);
    }

    public function lock(int $id): Voucher
    {
        return $this->model->with('allocations')->lockForUpdate()->findOrFail($id);
    }

    public function create(array $data): Voucher
    {
        return $this->model->create($data);
    }

    public function update(Model $voucher, array $data): Voucher
    {
        $voucher->update($data);

        return $voucher;
    }

    public function addAllocation(Voucher $voucher, Model $document, array $amounts, ?int $journalEntryId = null): VoucherAllocation
    {
        return $voucher->allocations()->create([
            'company_id'       => $voucher->company_id,
            'invoice_id'       => $document instanceof Invoice ? $document->id : null,
            'vendor_bill_id'   => $document instanceof VendorBill ? $document->id : null,
            'journal_entry_id' => $journalEntryId,
        ] + $amounts);
    }

    /** RV-2026-0001 / PV-2026-0001: one sequence per company, type and year. Call inside a transaction. */
    public function nextNumber(string $type, string $date, int $companyId): string
    {
        // Two vouchers saved at the same moment must not get the same number.
        Company::whereKey($companyId)->lockForUpdate()->first();

        $prefix = ($type === 'receipt' ? 'RV' : 'PV').'-'.substr($date, 0, 4).'-';
        $last   = $this->model->withTrashed()
            ->where('company_id', $companyId)
            ->where('number', 'like', $prefix.'%')
            ->selectRaw('MAX(CAST(SUBSTRING(number, ?) AS UNSIGNED)) as last', [strlen($prefix) + 1])
            ->value('last');

        return $prefix.str_pad((string) ((int) $last + 1), 4, '0', STR_PAD_LEFT);
    }

    // ── Parties and their documents ───────────────────────────────────────────

    public function parties(string $type): Collection
    {
        return self::PARTIES[$type]::query()->orderBy('name')->get();
    }

    public function findParty(string $type, int $id): ?Model
    {
        return self::PARTIES[$type]::withTrashed()->find($id);
    }

    public function changePartyBalance(Model $party, int $cents): void
    {
        $party->increment('balance', $cents);
    }

    /**
     * What an employee still owes from advances: vouchers paid to them less what approved payrolls took back.
     * Locks the employee, and reads with locks, so a payroll and a cancellation cannot use the same advance.
     */
    public function lockEmployeeAdvance(int $employeeId): int
    {
        Employee::withTrashed()->whereKey($employeeId)->lockForUpdate()->first();

        $paid   = $this->model->newQuery()->where('party_type', 'employee')->where('party_id', $employeeId)
            ->where('status', 'posted')->lockForUpdate()->sum('amount');
        $repaid = PayrollItem::where('employee_id', $employeeId)->where('category', 'advance')
            ->whereHas('payrollRun', fn ($q) => $q->where('status', '!=', 'draft'))->lockForUpdate()->sum('amount');

        return (int) $paid - (int) $repaid;
    }

    public function openDocuments(string $partyType, int $partyId): Collection
    {
        return $this->documents($partyType)
            ->where($partyType.'_id', $partyId)
            ->whereIn('status', ['unpaid', 'partial'])
            ->orderByRaw('COALESCE(due_date, date)')
            ->orderBy('id')
            ->get();
    }

    public function lockDocument(string $partyType, int $id): ?Model
    {
        return $this->documents($partyType)->lockForUpdate()->find($id);
    }

    /** Adds to (or with negative amounts takes back from) what was paid on an invoice or bill. $base is its value in the books. */
    public function changePaidAmount(Model $document, int $cents, int $base): void
    {
        $this->settle($document, 'paid_amount', $cents, $base);
    }

    /** The same for what was settled by a return instead of money. */
    public function changeCreditedAmount(Model $document, int $cents, int $base): void
    {
        $this->settle($document, 'credited_amount', $cents, $base);
    }

    private function settle(Model $document, string $column, int $cents, int $base): void
    {
        $document->{$column} += $cents;
        $document->base_settled += $base;
        $document->status = match (true) {
            $document->balance_due <= 0             => 'paid',
            $document->balance_due < $document->total => 'partial',
            default                                 => 'unpaid',
        };
        $document->save();
    }

    private function documents(string $partyType)
    {
        return $partyType === 'customer' ? Invoice::query() : VendorBill::query();
    }

    // ── Statement of account ──────────────────────────────────────────────────

    public function partyBalanceBefore(string $type, int $partyId, string $date): int
    {
        return (int) DB::query()->fromSub($this->movements($type, $partyId), 'm')
            ->where('date', '<', $date)
            ->selectRaw('COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0) as balance')
            ->value('balance');
    }

    public function partyMovements(string $type, int $partyId, string $from, string $to): SupportCollection
    {
        return DB::query()->fromSub($this->movements($type, $partyId), 'm')
            ->whereBetween('date', [$from, $to])
            ->orderBy('date')->orderBy('position')->orderBy('id')
            ->get();
    }

    /** Documents, returns and vouchers, and cancellations on the day they were made. In the company's currency. */
    private function movements(string $type, int $partyId): Builder
    {
        $isCustomer = $type === 'customer';
        // An invoice is a debit on a customer; a bill is a credit on a vendor. Returns are the opposite.
        $document = $isCustomer ? 'base_total as debit, 0 as credit' : '0 as debit, base_total as credit';
        $return   = $isCustomer ? '0 as debit, base_total as credit' : 'base_total as debit, 0 as credit';
        // Money received is a credit and money paid is a debit, whoever the party is (a refund is paid to a customer).
        // A gain or loss on the exchange rate is not part of what the party paid off.
        $settled  = 'CAST(base_amount AS SIGNED) - exchange_difference';
        $voucher  = "IF(type = 'payment', {$settled}, 0) as debit, IF(type = 'receipt', {$settled}, 0) as credit";
        $reverse  = "IF(type = 'receipt', {$settled}, 0) as debit, IF(type = 'payment', {$settled}, 0) as credit";
        $number   = $isCustomer ? 'invoice_number' : 'bill_number';
        $kind     = $isCustomer ? 'invoice' : 'bill';

        $vouchers = fn () => $this->model->newQuery()->where('party_type', $type)->where('party_id', $partyId);

        $movements = $this->documents($type)
            ->where($type.'_id', $partyId)
            ->where('status', '!=', 'draft')
            ->selectRaw("id, date, '{$kind}' as kind, {$number} as reference, 0 as position, {$document}")
            ->toBase()
            ->unionAll(ReturnNote::query()->where('party_type', $type)->where('party_id', $partyId)
                ->selectRaw("id, date, CONCAT(type, '_note') as kind, number as reference, 1 as position, {$return}")->toBase())
            ->unionAll($vouchers()
                ->selectRaw("id, date, 'voucher' as kind, number as reference, 2 as position, {$voucher}")->toBase())
            ->unionAll($vouchers()->where('status', 'cancelled')
                ->selectRaw("id, cancelled_on as date, 'voucher_cancelled' as kind, number as reference, 3 as position, {$reverse}")->toBase());

        $movements->unionAll(ReturnNote::query()->where('party_type', $type)->where('party_id', $partyId)->whereNotNull('cancelled_on')
            ->selectRaw("id, cancelled_on as date, CONCAT(type, '_note_cancelled') as kind, number as reference, 3 as position, {$document}")->toBase());

        foreach ($this->exchangeDifferences($type, $partyId) as $differences) {
            $movements->unionAll($differences);
        }

        if ($isCustomer) {
            $movements->unionAll(Invoice::query()->where('customer_id', $partyId)->where('status', 'cancelled')
                ->selectRaw("id, cancelled_on as date, 'invoice_cancelled' as kind, invoice_number as reference, 3 as position, {$return}")->toBase());
        }

        return $movements;
    }

    /**
     * An advance or a credit used on a document with another exchange rate: the two do not cancel out in the
     * books, so the balance moves by the difference. It goes back when the voucher or the return is cancelled.
     *
     * @return Builder[]
     */
    private function exchangeDifferences(string $type, int $partyId): array
    {
        $up   = 'GREATEST(a.exchange_difference, 0)';
        $down = 'GREATEST(-a.exchange_difference, 0)';
        // More owed is a debit on a customer and a credit on a vendor.
        [$debit, $credit] = $type === 'customer' ? [$up, $down] : [$down, $up];

        $used = fn (string $allocations, string $key, string $source) => DB::table("{$allocations} as a")
            ->join("{$source} as s", 's.id', '=', "a.{$key}")
            ->leftJoin('journal_entries as e', 'e.id', '=', 'a.journal_entry_id')
            ->where('s.party_type', $type)->where('s.party_id', $partyId)
            ->whereNull('a.deleted_at')->whereNull('s.deleted_at')
            ->where('a.exchange_difference', '!=', 0);
        $row = fn (string $date, string $debit, string $credit) => "s.id, {$date} as date, 'exchange_difference' as kind, s.number as reference, 3 as position, {$debit} as debit, {$credit} as credit";

        return [
            $used('voucher_allocations', 'voucher_id', 'vouchers')->selectRaw($row('COALESCE(e.date, s.date)', $debit, $credit)),
            $used('voucher_allocations', 'voucher_id', 'vouchers')->where('s.status', 'cancelled')->selectRaw($row('s.cancelled_on', $credit, $debit)),
            $used('return_note_allocations', 'return_note_id', 'return_notes')->selectRaw($row('COALESCE(e.date, s.date)', $debit, $credit)),
            $used('return_note_allocations', 'return_note_id', 'return_notes')->whereNotNull('s.cancelled_on')->selectRaw($row('s.cancelled_on', $credit, $debit)),
        ];
    }
}

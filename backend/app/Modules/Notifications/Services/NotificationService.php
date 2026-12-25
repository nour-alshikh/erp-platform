<?php

namespace App\Modules\Notifications\Services;

use App\Base\BaseService;
use App\Models\User;
use App\Modules\Assets\Services\DepreciationService;
use App\Modules\Budgets\Services\BudgetReportService;
use App\Modules\HR\Repositories\Interfaces\LeaveRequestRepositoryInterface;
use App\Modules\Inventory\Repositories\Interfaces\StockLayerRepositoryInterface;
use App\Modules\Notifications\Repositories\Interfaces\NotificationRepositoryInterface;
use App\Modules\Purchasing\Repositories\Interfaces\VendorBillRepositoryInterface;
use App\Modules\Sales\Repositories\Interfaces\InvoiceRepositoryInterface;
use Illuminate\Support\Collection;

/**
 * Alerts are read from the data each time, so they appear and go away by themselves: paying an invoice
 * is enough to clear its alert.
 */
class NotificationService extends BaseService
{
    public const BILL_DUE_DAYS = 7;

    /** Most alerts of one type. Whoever has more than this works from the list itself. */
    private const LIMIT = 100;

    /** Type => permissions, any of which is enough. */
    private const TYPES = [
        'low_stock'       => ['view-inventory', 'manage-stock'],
        'invoice_overdue' => ['view-sales', 'view-reports'],
        'bill_due'        => ['view-purchasing'],
        'leave_pending'   => ['manage-employees'],
        'depreciation_due' => ['manage-journals'],
        'over_budget'     => ['view-reports'],
    ];

    public function __construct(
        private readonly NotificationRepositoryInterface $reads,
        private readonly StockLayerRepositoryInterface $stock,
        private readonly InvoiceRepositoryInterface $invoices,
        private readonly VendorBillRepositoryInterface $bills,
        private readonly LeaveRequestRepositoryInterface $leaves,
        private readonly DepreciationService $depreciation,
        private readonly BudgetReportService $budgets,
    ) {}

    /** Unread first. */
    public function forUser(User $user): Collection
    {
        $read   = $this->reads->readKeys($user->id);
        $alerts = collect();

        foreach (self::TYPES as $type => $permissions) {
            if (! $user->canAny($permissions)) {
                continue;
            }
            $found = $this->find($type, $user->company_id);

            // Alerts that are over are forgotten, so they are new if they come back.
            $over = array_diff(preg_grep("/^{$type}:/", $read), $found->pluck('key')->all());
            if ($over && $found->count() < self::LIMIT) {
                $this->reads->forget($user->id, $over);
            }
            $alerts = $alerts->concat($found->map(fn (array $alert) => $alert + ['type' => $type, 'read' => in_array($alert['key'], $read, true)]));
        }

        return $alerts->sortBy('read')->values();
    }

    public function markRead(User $user, array $keys): void
    {
        $this->reads->markRead($user->id, $user->company_id, $keys);
    }

    private function find(string $type, int $companyId): Collection
    {
        return match ($type) {
            'low_stock' => $this->stock->lowStock(self::LIMIT)->map(fn ($row) => [
                'key'  => "low_stock:{$row->product_id}:{$row->warehouse_id}",
                'data' => $row->only(['product_name', 'warehouse_name', 'qty', 'reorder_point']),
            ]),
            'invoice_overdue' => $this->invoices->matching(['overdue' => 1], self::LIMIT)->map(fn ($invoice) => [
                'key'  => "invoice_overdue:{$invoice->id}",
                'data' => $this->document($invoice->invoice_number, $invoice->customer?->name, $invoice),
            ]),
            'bill_due' => $this->bills->matching(['due_within' => self::BILL_DUE_DAYS], self::LIMIT)->map(fn ($bill) => [
                'key'  => "bill_due:{$bill->id}",
                'data' => $this->document($bill->bill_number, $bill->vendor?->name, $bill),
            ]),
            'leave_pending' => $this->leaves->matching(['status' => 'pending'], self::LIMIT)->map(fn ($leave) => [
                'key'  => "leave_pending:{$leave->id}",
                'data' => [
                    'employee' => $leave->employee?->name,
                    'type'     => $leave->leaveType?->name,
                    'from'     => $leave->from_date->toDateString(),
                    'to'       => $leave->to_date->toDateString(),
                ],
            ]),
            'depreciation_due' => collect($this->depreciation->due())->map(fn (array $due) => [
                'key'  => "depreciation_due:{$due['month']->format('Y-m')}",
                'data' => ['month' => $due['month']->toDateString(), 'amount' => array_sum($due['amounts'])],
            ])->take(self::LIMIT),
            // Told again in a new month, if it is still over.
            'over_budget' => $this->budgets->overspent($companyId)->map(fn (array $over) => [
                'key'  => "over_budget:{$over['budget_id']}:{$over['account_id']}:{$over['month']}",
                'data' => $over,
            ])->take(self::LIMIT),
        };
    }

    private function document(string $number, ?string $party, $document): array
    {
        return [
            'number'   => $number,
            'party'    => $party,
            'amount'   => $document->balance_due,
            'currency' => $document->currency,
            'due_date' => $document->due_date->toDateString(),
            'days'     => (int) today()->diffInDays($document->due_date, false), // negative: days late
        ];
    }
}

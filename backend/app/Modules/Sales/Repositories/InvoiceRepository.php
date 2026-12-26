<?php

namespace App\Modules\Sales\Repositories;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Sales\Models\Invoice;
use App\Modules\Sales\Repositories\Interfaces\InvoiceRepositoryInterface;

class InvoiceRepository extends BaseRepository implements InvoiceRepositoryInterface
{
    protected const WITH = ['customer', 'warehouse'];

    protected const SEARCH = ['invoice_number', 'customer.name'];

    protected const FILTERS = ['status', 'customer_id'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

    protected const SORTS = [
        'invoice_number', 'customer.name', 'date', 'due_date', 'status',
        'total' => 'base_total',
        'balance_due' => "case when status = 'cancelled' then 0 else 1.0 * base_total - base_settled end",
    ];

    public function __construct(Invoice $model)
    {
        parent::__construct($model);
    }

    /** overdue=1: not fully paid, and the due date has passed. */
    protected function applyFilters(Builder $query, array $filters): void
    {
        if (! empty($filters['overdue'])) {
            $query->whereIn('status', ['unpaid', 'partial'])->where('due_date', '<', now()->toDateString());
        }
    }

    public function findOrFail(int $id): Invoice
    {
        return $this->model->with(['customer', 'warehouse', 'lines.product', 'lines.returnLines', 'payments.voucher', 'returnNotes'])->findOrFail($id);
    }

    public function lock(int $id): Invoice
    {
        return $this->model->with(['lines.product', 'lines.returnLines', 'salesOrder'])->lockForUpdate()->findOrFail($id);
    }

    public function create(array $data): Invoice
    {
        return $this->model->create($data);
    }

    public function update(Model $invoice, array $data): Invoice
    {
        $invoice->update($data);
        return $invoice->fresh('customer');
    }

    /** Continues after the highest number, because opening documents keep the numbers they had before. */
    public function nextInvoiceNumber(): string
    {
        $prefix = 'INV-'.now()->year.'-';
        $last   = $this->model->withTrashed()
            ->whereRaw('invoice_number REGEXP ?', ["^{$prefix}[0-9]{1,9}$"])
            ->selectRaw('MAX(CAST(SUBSTRING(invoice_number, ?) AS UNSIGNED)) as last', [strlen($prefix) + 1])
            ->value('last');

        return $prefix.str_pad((string) ((int) $last + 1), 4, '0', STR_PAD_LEFT);
    }
}

<?php

namespace App\Modules\Accounting\Repositories;

use App\Base\BaseRepository;
use App\Models\Company;
use App\Modules\Accounting\Models\ReturnNote;
use App\Modules\Accounting\Repositories\Interfaces\ReturnNoteRepositoryInterface;
use App\Modules\Sales\Models\Invoice;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class ReturnNoteRepository extends BaseRepository implements ReturnNoteRepositoryInterface
{
    private const RELATIONS = ['party', 'invoice', 'vendorBill', 'allocations', 'refunds'];

    protected const WITH = self::RELATIONS;

    protected const SEARCH = ['number', 'notes', 'invoice.invoice_number', 'vendorBill.bill_number'];

    protected const FILTERS = ['type'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

    protected const SORTS = [
        'number', 'date',
        'total' => 'base_total',
    ];

    public function __construct(ReturnNote $model)
    {
        parent::__construct($model);
    }

    protected function applySearch(Builder $query, string $like): void
    {
        $query->orWhereHasMorph('party', '*', fn ($q) => $q->where('name', 'like', $like));
    }

    public function findOfType(string $type, int $id): ReturnNote
    {
        return $this->model->with([
            ...self::RELATIONS, 'lines.product', 'warehouse', 'company', 'allocations.invoice', 'allocations.vendorBill',
        ])->where('type', $type)->findOrFail($id);
    }

    public function lockOfType(string $type, int $id): ReturnNote
    {
        return $this->model->where('type', $type)->lockForUpdate()->findOrFail($id);
    }

    public function createWithLines(array $data, array $lines): ReturnNote
    {
        $note = $this->model->create($data);
        $note->lines()->createMany(array_map(fn ($line) => $line + ['company_id' => $note->company_id], $lines));

        return $note;
    }

    public function update(Model $note, array $data): ReturnNote
    {
        $note->update($data);

        return $note;
    }

    public function addAllocation(ReturnNote $note, Model $document, array $amounts, int $journalEntryId): void
    {
        $note->allocations()->create([
            'company_id'       => $note->company_id,
            $document instanceof Invoice ? 'invoice_id' : 'vendor_bill_id' => $document->id,
            'journal_entry_id' => $journalEntryId,
        ] + $amounts);
    }

    /** CN-2026-0001 / DN-2026-0001. Locks the company, so call it first inside the transaction. */
    public function nextNumber(string $type, string $date, int $companyId): string
    {
        Company::whereKey($companyId)->lockForUpdate()->first();

        $prefix = ($type === 'credit' ? 'CN' : 'DN').'-'.substr($date, 0, 4).'-';
        $last   = $this->model->withTrashed()
            ->where('company_id', $companyId)
            ->where('number', 'like', $prefix.'%')
            ->selectRaw('MAX(CAST(SUBSTRING(number, ?) AS UNSIGNED)) as last', [strlen($prefix) + 1])
            ->value('last');

        return $prefix.str_pad((string) ((int) $last + 1), 4, '0', STR_PAD_LEFT);
    }
}

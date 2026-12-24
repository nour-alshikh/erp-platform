<?php

namespace App\Modules\Documents\Repositories;

use App\Modules\Accounting\Models\Voucher;
use App\Modules\Documents\Models\DocumentFile;
use App\Modules\Documents\Repositories\Interfaces\DocumentFileRepositoryInterface;
use App\Modules\HR\Models\PayrollItem;
use App\Modules\HR\Models\PayrollRun;
use App\Modules\Purchasing\Models\PurchaseOrder;
use App\Modules\Sales\Models\Invoice;
use App\Modules\Sales\Models\Quotation;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

class DocumentFileRepository implements DocumentFileRepositoryInterface
{
    private const SOURCES = [
        'invoice'        => [Invoice::class, ['customer', 'lines.product']],
        'quotation'      => [Quotation::class, ['customer', 'lines.product']],
        'purchase_order' => [PurchaseOrder::class, ['vendor', 'lines.product']],
        'voucher'        => [Voucher::class, ['party', 'cashAccount', 'counterAccount', 'allocations.invoice', 'allocations.vendorBill', 'returnNote']],
        'payslip'        => [PayrollRun::class, []],
    ];

    /** Records deleted later still belong on the documents that name them. */
    private const KEEP_DELETED = ['customer', 'vendor', 'lines.product'];

    public function create(array $data): DocumentFile
    {
        return DocumentFile::create($data);
    }

    public function find(int $id): ?DocumentFile
    {
        return DocumentFile::find($id);
    }

    public function findForUser(int $id, int $userId): DocumentFile
    {
        return DocumentFile::where('user_id', $userId)->findOrFail($id);
    }

    public function update(Model $file, array $data): DocumentFile
    {
        $file->update($data);

        return $file;
    }

    public function madeBefore(\DateTimeInterface $time, int $limit): Collection
    {
        return DocumentFile::withoutGlobalScopes()->where('created_at', '<', $time)->limit($limit)->get();
    }

    public function forget(DocumentFile $file): void
    {
        $file->forceDelete();
    }

    public function source(DocumentFile $file): Model
    {
        [$model, $relations] = self::SOURCES[$file->type];

        $with = [];
        foreach ($relations as $relation) {
            in_array($relation, self::KEEP_DELETED, true)
                ? $with[$relation] = fn ($query) => $query->withTrashed()
                : $with[] = $relation;
        }

        return $model::with($with)->where('company_id', $file->company_id)->findOrFail($file->source_id);
    }

    public function payslipItems(DocumentFile $file): Collection
    {
        return PayrollItem::with(['employee' => fn ($query) => $query->withTrashed()->with(['department', 'position'])])
            ->where('company_id', $file->company_id)
            ->where('payroll_run_id', $file->source_id)
            ->where('employee_id', $file->employee_id)
            ->orderBy('type')->orderByDesc('is_auto')->orderBy('id')
            ->get();
    }
}

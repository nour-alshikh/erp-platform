<?php

namespace App\Modules\Manufacturing\Services;

use App\Base\BaseService;
use App\Modules\Accounting\Services\AccountingService;
use App\Modules\Inventory\Services\StockIssueService;
use App\Modules\Inventory\Services\StockReturnService;
use App\Modules\Manufacturing\Models\ManufacturingOrder;
use App\Modules\Manufacturing\Models\ManufacturingOrderLine;
use App\Modules\Manufacturing\Repositories\Interfaces\BomRepositoryInterface;
use App\Modules\Manufacturing\Repositories\Interfaces\ManufacturingOrderRepositoryInterface;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ManufacturingService extends BaseService
{
    private const SOURCE = 'manufacturing_order';

    public function __construct(
        private readonly ManufacturingOrderRepositoryInterface $orders,
        private readonly BomRepositoryInterface $boms,
        private readonly ReservationService $reservations,
        private readonly StockIssueService $issues,
        private readonly StockReturnService $receipts,
        private readonly AccountingService $accounting,
        private readonly CompanyRepositoryInterface $companies,
    ) {}

    public function list(array $filters): LengthAwarePaginator
    {
        return $this->orders->list($filters);
    }

    /** A planned one also says what it may use from its warehouse. */
    public function get(int $id): ManufacturingOrder
    {
        $order = $this->orders->findOrFail($id);

        if ($order->status === 'planned') {
            $this->reservations->fillLines($order);
        }

        return $order;
    }

    public function create(array $data, int $companyId): ManufacturingOrder
    {
        return DB::transaction(function () use ($data, $companyId) {
            // Numbers are given one at a time.
            $this->companies->lock($companyId);

            $bom = $this->boms->forProduct($data['product_id'])
                ?? throw ValidationException::withMessages(['product_id' => __('This product has no bill of materials yet.')]);

            $order = $this->orders->create([
                'company_id'  => $companyId,
                'number'      => $this->orders->nextNumber($data['date']),
                'bom_id'      => $bom->id,
                'product_id'  => $bom->product_id,
                'labour_cost' => $bom->labourFor($data['qty']),
            ] + $this->details($data));
            $this->orders->replaceLines($order, $bom->materialsFor($data['qty']));

            return $this->get($order->id);
        });
    }

    /** Another quantity needs other materials, by the recipe as it is now. */
    public function update(int $id, array $data): ManufacturingOrder
    {
        return DB::transaction(function () use ($id, $data) {
            $order   = $this->lockPlanned($id);
            $changed = $data['qty'] !== $order->qty;

            $this->orders->update($order, $this->details($data) + ($changed ? ['labour_cost' => $order->bom->labourFor($data['qty'])] : []));
            if ($changed) {
                $this->orders->replaceLines($order, $order->bom->materialsFor($data['qty']));
            }

            return $this->get($id);
        });
    }

    public function cancel(int $id): ManufacturingOrder
    {
        return DB::transaction(function () use ($id) {
            $this->orders->update($this->lockPlanned($id), ['status' => 'cancelled']);

            return $this->get($id);
        });
    }

    /**
     * The materials leave stock at their real cost, and the product enters it for the same amount plus the work.
     * Both are in account 1030, so only the work needs an entry: wages and power are already expenses, and
     * 5130 takes them out of the expenses until the product is sold.
     */
    public function finish(int $id, array $data): ManufacturingOrder
    {
        return DB::transaction(function () use ($id, $data) {
            $order  = $this->lockPlanned($id);
            $used   = array_column($data['lines'] ?? [], 'used_qty', 'id');
            $labour = $data['labour_cost'] ?? $order->labour_cost;
            $lines  = $order->lines->map(fn (ManufacturingOrderLine $line) => [$line, (int) ($used[$line->id] ?? $line->qty)]);

            if ($lines->sum(1) === 0) {
                throw ValidationException::withMessages(['lines' => __('Enter how much was used of at least one material.')]);
            }

            $materials = 0;
            foreach ($lines as [$line, $qty]) {
                $this->reservations->assertFree($line->product_id, $order->warehouse_id, $qty, 'lines', $order);
                $cost       = $qty ? $this->issues->issue($line->product, $order->warehouse_id, $qty, $data['date'], $order->company_id) : 0;
                $materials += $cost;
                $line->update(['used_qty' => $qty, 'cost' => $cost]);
            }

            $this->receipts->receive($order->product_id, $order->warehouse_id, $data['produced_qty'], $materials + $labour, $data['date'], $order->company_id);

            $entry = $this->accounting->postAmounts(['1030' => $labour, '5130' => -$labour], [
                'date'         => $data['date'],
                'reference'    => $order->number,
                'description'  => "Work on {$order->product->name}",
                'source_type'  => self::SOURCE,
                'source_id'    => $order->id,
                'warehouse_id' => $order->warehouse_id,
            ], $order->company_id);

            $this->orders->update($order, [
                'status' => 'done', 'done_on' => $data['date'], 'produced_qty' => $data['produced_qty'],
                'material_cost' => $materials, 'labour_cost' => $labour, 'journal_entry_id' => $entry?->id,
            ]);

            return $this->get($id);
        });
    }

    /** Takes the product back out of stock and returns the materials, for an order that was finished by mistake. */
    public function undo(int $id): ManufacturingOrder
    {
        return DB::transaction(function () use ($id) {
            $order = $this->orders->lock($id);
            if ($order->status !== 'done') {
                throw ValidationException::withMessages(['status' => __('This order is not done.')]);
            }

            $date = max(now()->toDateString(), $order->done_on->toDateString());
            $this->receipts->takeBack($order->product_id, $order->warehouse_id, $order->produced_qty, $order->total_cost, $date, $order->company_id,
                __('Some of what was made has already left the warehouse, so this cannot be undone.'));

            foreach ($order->lines as $line) {
                if ($line->used_qty) {
                    $this->receipts->receive($line->product_id, $order->warehouse_id, $line->used_qty, $line->cost, $date, $order->company_id);
                }
                $line->update(['used_qty' => null, 'cost' => null]);
            }
            if ($order->journal_entry_id) {
                $this->accounting->reverseEntry($order->journal_entry_id, $date);
            }

            $this->orders->update($order, ['status' => 'planned', 'done_on' => null, 'produced_qty' => null, 'material_cost' => null, 'journal_entry_id' => null]);

            return $this->get($id);
        });
    }

    private function details(array $data): array
    {
        return ['warehouse_id' => $data['warehouse_id'], 'qty' => $data['qty'], 'date' => $data['date'], 'notes' => $data['notes'] ?? null]
            + array_intersect_key($data, ['reserve_materials' => true]);
    }

    private function lockPlanned(int $id): ManufacturingOrder
    {
        $order = $this->orders->lock($id);

        if ($order->status !== 'planned') {
            throw ValidationException::withMessages(['status' => __('Only a planned order can be changed.')]);
        }

        return $order;
    }
}

<?php

namespace App\Modules\Inventory\Services;

use App\Base\BaseService;
use App\Jobs\Inventory\CheckLowStockJob;
use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Services\AccountingService;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Repositories\Interfaces\ProductRepositoryInterface;
use App\Modules\Inventory\Repositories\Interfaces\StockMovementRepositoryInterface;
use App\Modules\Inventory\Repositories\Interfaces\WarehouseRepositoryInterface;
use App\Modules\Manufacturing\Services\ReservationService;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InventoryService extends BaseService
{
    public function __construct(
        private readonly ProductRepositoryInterface      $products,
        private readonly WarehouseRepositoryInterface    $warehouses,
        private readonly StockMovementRepositoryInterface $movements,
        private readonly AccountingService $accounting,
        private readonly ReservationService $reservations,
    ) {}

    // ── Products ──────────────────────────────────────────────────────────────

    public function listProducts(array $filters = []): LengthAwarePaginator
    {
        return $this->products->list($filters);
    }

    public function getProduct(int $id)
    {
        return $this->products->findOrFail($id);
    }

    public function createProduct(array $data)
    {
        return $this->products->create($data);
    }

    public function updateProduct(int $id, array $data)
    {
        return $this->products->update($this->products->findOrFail($id), $data);
    }

    public function deleteProduct(int $id): void
    {
        $this->products->delete($this->products->findOrFail($id));
    }

    // ── Warehouses ────────────────────────────────────────────────────────────

    public function listWarehouses()
    {
        return $this->warehouses->all();
    }

    public function getWarehouse(int $id)
    {
        return $this->warehouses->findOrFail($id);
    }

    public function createWarehouse(array $data)
    {
        return $this->warehouses->create($data);
    }

    public function updateWarehouse(int $id, array $data)
    {
        return $this->warehouses->update($this->warehouses->findOrFail($id), $data);
    }

    public function deleteWarehouse(int $id): void
    {
        $this->warehouses->delete($this->warehouses->findOrFail($id));
    }

    // ── Stock Movements ───────────────────────────────────────────────────────

    public function listMovements(array $filters = []): LengthAwarePaginator
    {
        return $this->movements->list($filters);
    }

    public function stockIn(array $data, int $companyId): StockMovement
    {
        return DB::transaction(function () use ($data, $companyId) {
            $movement = $this->movements->create([
                'company_id'    => $companyId,
                'product_id'    => $data['product_id'],
                'warehouse_id'  => $data['warehouse_id'],
                'type'          => 'in',
                'qty'           => $data['qty'],
                'cost_per_unit' => $data['cost_per_unit'],
                'date'          => $data['date'] ?? now()->toDateString(),
            ]);

            StockLayer::create([
                'company_id'    => $companyId,
                'product_id'    => $data['product_id'],
                'warehouse_id'  => $data['warehouse_id'],
                'qty_remaining' => $data['qty'],
                'cost_per_unit' => $data['cost_per_unit'],
                'date'          => $data['date'] ?? now()->toDateString(),
            ]);

            $this->postAdjustment($movement, 'STOCK-IN-'.$movement->id,
                'Manual stock in (opening stock / adjustment)', '1030', '3010',
                (int) $data['qty'] * (int) $data['cost_per_unit']);

            $movement->logManualMovement();

            return $movement->load(['product', 'warehouse']);
        });
    }

    /** Also takes what is reserved for manufacturing: goods that broke or got lost are gone either way. */
    public function stockOut(array $data, int $companyId): StockMovement
    {
        return DB::transaction(function () use ($data, $companyId) {
            $product   = $this->products->findOrFail($data['product_id']);
            $available = $product->currentStock($data['warehouse_id']);

            if ($available < $data['qty']) {
                throw ValidationException::withMessages([
                    'qty' => __('Not enough stock in this warehouse. Available: :available, needed: :needed.', ['available' => $available, 'needed' => $data['qty']]),
                ]);
            }

            $cogsTotal   = $this->costOf($this->reduceLayers($data['product_id'], $data['warehouse_id'], $data['qty']));
            $costPerUnit = $data['qty'] > 0 ? intdiv($cogsTotal, $data['qty']) : 0;

            $movement = $this->movements->create([
                'company_id'    => $companyId,
                'product_id'    => $data['product_id'],
                'warehouse_id'  => $data['warehouse_id'],
                'type'          => 'out',
                'qty'           => $data['qty'],
                'cost_per_unit' => $costPerUnit,
                'date'          => $data['date'] ?? now()->toDateString(),
            ]);

            $this->postAdjustment($movement, 'STOCK-OUT-'.$movement->id,
                'Manual stock out (damage / loss / internal use)', '5010', '1030', $cogsTotal);

            $newStock = $available - $data['qty'];
            if ($newStock <= $product->reorder_point) {
                CheckLowStockJob::dispatch($data['product_id'], $data['warehouse_id'], $newStock);
            }

            $movement->logManualMovement();

            return $movement->load(['product', 'warehouse']);
        });
    }

    public function transfer(array $data, int $companyId): array
    {
        return DB::transaction(function () use ($data, $companyId) {
            $productId = $data['product_id'];
            $fromId    = $data['from_warehouse_id'];
            $toId      = $data['to_warehouse_id'];
            $qty       = $data['qty'];

            if ($fromId === $toId) {
                throw ValidationException::withMessages([
                    'to_warehouse_id' => __('Source and destination warehouses must differ.'),
                ]);
            }

            $product   = $this->products->findOrFail($productId);
            $available = $product->currentStock($fromId);

            if ($available < $qty) {
                throw ValidationException::withMessages([
                    'qty' => __('Not enough stock in this warehouse. Available: :available, needed: :needed.', ['available' => $available, 'needed' => $qty]),
                ]);
            }

            $this->reservations->assertFree($productId, $fromId, $qty, 'qty');

            $taken       = $this->reduceLayers($productId, $fromId, $qty);
            $costPerUnit = $qty > 0 ? intdiv($this->costOf($taken), $qty) : 0;
            $date        = $data['date'] ?? now()->toDateString();

            $out = $this->movements->create([
                'company_id'    => $companyId,
                'product_id'    => $productId,
                'warehouse_id'  => $fromId,
                'type'          => 'transfer',
                'qty'           => $qty,
                'cost_per_unit' => $costPerUnit,
                'date'          => $date,
            ]);

            $in = $this->movements->create([
                'company_id'    => $companyId,
                'product_id'    => $productId,
                'warehouse_id'  => $toId,
                'type'          => 'transfer',
                'qty'           => $qty,
                'cost_per_unit' => $costPerUnit,
                'date'          => $date,
            ]);

            // Goods bought at different costs keep them, so the value of the stock does not change by a cent.
            foreach ($taken as [$units, $unitCost]) {
                StockLayer::create([
                    'company_id'    => $companyId,
                    'product_id'    => $productId,
                    'warehouse_id'  => $toId,
                    'qty_remaining' => $units,
                    'cost_per_unit' => $unitCost,
                    'date'          => $date,
                ]);
            }

            $out->logManualMovement();
            $in->logManualMovement();

            return [
                $out->load(['product', 'warehouse']),
                $in->load(['product', 'warehouse']),
            ];
        });
    }

    public function levels(): array
    {
        return $this->reservations->levels()
            ->map(fn ($row) => [
                'product'   => $row->product,
                'warehouse' => $row->warehouse,
                'qty'       => $row->qty,
                'reserved'  => $row->reserved,
                'free'      => $row->free,
            ])
            ->all();
    }

    public function lowStock(): array
    {
        return StockLayer::with(['product', 'warehouse'])
            ->select('product_id', 'warehouse_id', DB::raw('SUM(qty_remaining) as qty'))
            ->groupBy('product_id', 'warehouse_id')
            ->get()
            ->filter(fn ($row) => (int) $row->qty <= $row->product->reorder_point)
            ->map(fn ($row) => [
                'product'       => $row->product,
                'warehouse'     => $row->warehouse,
                'qty'           => (int) $row->qty,
                'reorder_point' => $row->product->reorder_point,
            ])
            ->values()
            ->all();
    }

    // ── FIFO helpers ──────────────────────────────────────────────────────────

    /** Oldest first. @return array{int, int}[] units taken and the cost of each */
    private function reduceLayers(int $productId, int $warehouseId, int $qty): array
    {
        $remaining = $qty;
        $taken     = [];

        $layers = StockLayer::where('product_id', $productId)
            ->where('warehouse_id', $warehouseId)
            ->where('qty_remaining', '>', 0)
            ->orderBy('date')
            ->orderBy('id')
            ->get();

        foreach ($layers as $layer) {
            if ($remaining <= 0) {
                break;
            }
            $take    = min($remaining, $layer->qty_remaining);
            $taken[] = [$take, $layer->cost_per_unit];
            $layer->decrement('qty_remaining', $take);
            $remaining -= $take;
        }

        return $taken;
    }

    private function costOf(array $taken): int
    {
        return array_sum(array_map(fn (array $part) => $part[0] * $part[1], $taken));
    }

    /** Posts a balanced two-line journal for a manual stock adjustment. */
    private function postAdjustment(StockMovement $movement, string $reference, string $description, string $debitCode, string $creditCode, int $amount): void
    {
        $debit  = Account::where('code', $debitCode)->first();
        $credit = Account::where('code', $creditCode)->first();

        if ($amount <= 0 || ! $debit || ! $credit) {
            return;
        }

        $entry = $this->accounting->createEntry([
            'date'         => $movement->date instanceof \DateTimeInterface ? $movement->date->format('Y-m-d') : (string) $movement->date,
            'reference'    => $reference,
            'description'  => $description,
            'warehouse_id' => $movement->warehouse_id,
            'lines'        => [
                ['account_id' => $debit->id,  'debit' => $amount, 'credit' => 0],
                ['account_id' => $credit->id, 'debit' => 0,       'credit' => $amount],
            ],
        ], $movement->company_id);

        $this->accounting->postEntry($entry->id);
    }
}

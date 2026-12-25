<?php

namespace App\Modules\Manufacturing\Services;

use App\Base\BaseService;
use App\Modules\Inventory\Repositories\Interfaces\StockLayerRepositoryInterface;
use App\Modules\Manufacturing\Models\Bom;
use App\Modules\Manufacturing\Repositories\Interfaces\BomRepositoryInterface;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BomService extends BaseService
{
    public function __construct(
        private readonly BomRepositoryInterface $boms,
        private readonly StockLayerRepositoryInterface $layers,
        private readonly CompanyRepositoryInterface $companies,
        private readonly ReservationService $reservations,
    ) {}

    public function list(array $filters): LengthAwarePaginator
    {
        $page = $this->boms->list($filters);
        $this->estimate($page->getCollection());

        return $page;
    }

    public function get(int $id): Bom
    {
        $bom = $this->boms->findOrFail($id);
        $this->estimate(collect([$bom]));

        return $bom;
    }

    public function create(array $data, int $companyId): Bom
    {
        return DB::transaction(function () use ($data, $companyId) {
            // One recipe per product, also when two are saved at once.
            $this->companies->lock($companyId);
            $this->assertNotOfItself($data['product_id'], $data['lines']);
            if ($this->boms->forProduct($data['product_id'])) {
                throw ValidationException::withMessages(['product_id' => __('This product already has a bill of materials. Open it to change it.')]);
            }
            $bom = $this->boms->create(['company_id' => $companyId, 'product_id' => $data['product_id']] + $this->details($data));
            $this->boms->replaceLines($bom, $data['lines']);

            return $this->get($bom->id);
        });
    }

    /** Orders that are already planned keep their materials. */
    public function update(int $id, array $data): Bom
    {
        return DB::transaction(function () use ($id, $data) {
            $bom = $this->boms->findOrFail($id);
            $this->assertNotOfItself($bom->product_id, $data['lines']);

            $before = $bom->activityLines();
            $this->boms->update($bom, $this->details($data));
            $this->boms->replaceLines($bom, $data['lines']);
            $bom->logLineChanges($before);

            return $this->get($id);
        });
    }

    public function delete(int $id): void
    {
        $this->boms->delete($this->boms->findOrFail($id));
    }

    private function details(array $data): array
    {
        return ['qty' => $data['qty'], 'labour_cost' => $data['labour_cost'] ?? 0, 'notes' => $data['notes'] ?? null];
    }

    private function assertNotOfItself(int $productId, array $lines): void
    {
        if (in_array($productId, array_map('intval', array_column($lines, 'product_id')), true)) {
            throw ValidationException::withMessages(['lines' => __('A product cannot be a material of itself.')]);
        }
    }

    /**
     * What the materials would cost today: their average cost in stock, or the cost price of what is not there.
     * And how many units the stock of all warehouses is enough for, without what planned orders reserved.
     */
    private function estimate(Collection $boms): void
    {
        $productIds = $boms->flatMap(fn (Bom $bom) => $bom->lines->pluck('product_id'))->unique()->all();
        $stock      = $this->layers->onHand($productIds);
        $free       = $this->reservations->levels($productIds)->groupBy('product_id')->map->sum('free');

        foreach ($boms as $bom) {
            foreach ($bom->lines as $line) {
                $onHand          = $stock[$line->product_id] ?? null;
                $line->available = (int) ($free[$line->product_id] ?? 0);
                $line->unit_cost = $onHand?->qty > 0 ? (int) round($onHand->value / $onHand->qty) : (int) $line->product?->cost_price;
            }
            $bom->material_cost = $bom->lines->sum(fn ($line) => $line->unit_cost * $line->qty);
            $bom->can_make      = (int) $bom->lines->min(fn ($line) => intdiv($line->available * $bom->qty, $line->qty));
        }
    }
}

<?php

namespace App\Modules\Manufacturing\Repositories;

use App\Base\BaseRepository;
use App\Modules\Manufacturing\Models\Bom;
use App\Modules\Manufacturing\Repositories\Interfaces\BomRepositoryInterface;

class BomRepository extends BaseRepository implements BomRepositoryInterface
{
    protected const WITH = ['product', 'lines.product'];

    protected const SEARCH = ['product.name', 'product.sku', 'lines.product.name'];

    protected const FILTERS = ['product_id'];

    protected const SORTS = ['product.name', 'product.selling_price'];

    public function __construct(Bom $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): Bom
    {
        return $this->model->with(self::WITH)->findOrFail($id);
    }

    public function forProduct(int $productId): ?Bom
    {
        return $this->model->with(self::WITH)->where('product_id', $productId)->first();
    }

    public function replaceLines(Bom $bom, array $lines): void
    {
        $bom->lines()->forceDelete();
        foreach ($lines as $line) {
            $bom->lines()->create(['company_id' => $bom->company_id, 'product_id' => $line['product_id'], 'qty' => $line['qty']]);
        }
        $bom->unsetRelation('lines');
    }
}

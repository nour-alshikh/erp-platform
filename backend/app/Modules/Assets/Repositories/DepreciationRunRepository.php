<?php

namespace App\Modules\Assets\Repositories;

use App\Base\BaseRepository;
use App\Modules\Assets\Models\DepreciationRun;
use App\Modules\Assets\Repositories\Interfaces\DepreciationRunRepositoryInterface;

class DepreciationRunRepository extends BaseRepository implements DepreciationRunRepositoryInterface
{
    protected const WITH = ['lines.asset'];

    protected const FILTERS = ['status'];

    protected const SORTS = ['month', 'status', 'amount'];

    public function __construct(DepreciationRun $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): DepreciationRun
    {
        return $this->model->with(self::WITH)->findOrFail($id);
    }

    public function last(): ?DepreciationRun
    {
        return $this->model->where('status', 'posted')->orderByDesc('month')->orderByDesc('id')->first();
    }

    public function add(int $companyId, string $month, array $amounts): DepreciationRun
    {
        $run = $this->model->create(['company_id' => $companyId, 'month' => $month, 'amount' => array_sum($amounts), 'status' => 'posted']);

        foreach ($amounts as $assetId => $amount) {
            $run->lines()->create(['company_id' => $companyId, 'fixed_asset_id' => $assetId, 'amount' => $amount]);
        }

        return $run;
    }
}

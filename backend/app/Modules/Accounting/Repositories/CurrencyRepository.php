<?php

namespace App\Modules\Accounting\Repositories;

use App\Base\BaseRepository;
use App\Modules\Accounting\Models\Currency;
use App\Modules\Accounting\Repositories\Interfaces\CurrencyRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;

class CurrencyRepository extends BaseRepository implements CurrencyRepositoryInterface
{
    public function __construct(Currency $model)
    {
        parent::__construct($model);
    }

    public function foreign(): Collection
    {
        return $this->model->where('is_base', false)->orderBy('code')->get();
    }

    public function findForeign(int $id): Currency
    {
        return $this->model->where('is_base', false)->findOrFail($id);
    }

    public function findForeignByCode(string $code): ?Currency
    {
        return $this->model->where('is_base', false)->where('code', $code)->first();
    }

    public function base(): ?Currency
    {
        return $this->model->where('is_base', true)->first();
    }
}

<?php

namespace App\Modules\Accounting\Repositories\Interfaces;

use App\Modules\Accounting\Models\Currency;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

interface CurrencyRepositoryInterface
{
    /** Without the company's own currency. */
    public function foreign(): Collection;
    public function findForeign(int $id): Currency;
    public function findForeignByCode(string $code): ?Currency;
    public function base(): ?Currency;
    public function create(array $data): Model;
    public function update(Model $currency, array $data): Model;
    public function delete(Model $currency): bool;
}

<?php

namespace App\Modules\Settings\Repositories\Interfaces;

use App\Models\Company;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

interface CompanyRepositoryInterface
{
    public function findOrFail(int $id): Company;
    public function lock(int $id): Company;
    public function create(array $data): Model;
    public function update(Model $company, array $data): Company;

    public function withUserCounts(array $ids): Collection;
    public function endLogins(int $companyId): void;
}

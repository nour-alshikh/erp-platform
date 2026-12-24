<?php

namespace App\Modules\Settings\Repositories\Interfaces;

use App\Models\Company;
use Illuminate\Database\Eloquent\Model;

interface CompanyRepositoryInterface
{
    public function findOrFail(int $id): Company;
    public function lock(int $id): Company;
    public function update(Model $company, array $data): Company;
}

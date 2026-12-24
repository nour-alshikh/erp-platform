<?php

namespace App\Modules\Settings\Repositories;

use App\Base\BaseRepository;
use App\Models\Company;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Laravel\Sanctum\PersonalAccessToken;

class CompanyRepository extends BaseRepository implements CompanyRepositoryInterface
{
    public function __construct(Company $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): Company
    {
        return $this->model->findOrFail($id);
    }

    public function lock(int $id): Company
    {
        return $this->model->lockForUpdate()->findOrFail($id);
    }

    public function update(Model $company, array $data): Company
    {
        $company->update($data);

        return $company;
    }

    public function withUserCounts(array $ids): Collection
    {
        return $this->model->withCount('users')->whereKey($ids)->orderBy('name')->get();
    }

    public function endLogins(int $companyId): void
    {
        PersonalAccessToken::where('company_id', $companyId)->delete();
    }
}

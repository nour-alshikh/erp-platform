<?php

namespace App\Modules\Settings\Repositories;

use App\Base\BaseRepository;
use App\Models\Company;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Illuminate\Database\Eloquent\Model;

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
}

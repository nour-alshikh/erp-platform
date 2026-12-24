<?php

namespace App\Modules\Settings\Services;

use App\Base\BaseService;
use App\Modules\Settings\Models\Branch;
use App\Modules\Settings\Repositories\Interfaces\BranchRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Validation\ValidationException;

class BranchService extends BaseService
{
    public function __construct(private readonly BranchRepositoryInterface $branches) {}

    public function list(): Collection
    {
        return $this->branches->all();
    }

    public function create(array $data, int $companyId): Branch
    {
        return $this->branches->create($data + ['company_id' => $companyId]);
    }

    public function update(int $id, array $data): Branch
    {
        return $this->branches->update($this->branches->findOrFail($id), $data);
    }

    /** Entries of a deleted branch keep it, so reports of earlier months do not change. */
    public function delete(int $id): void
    {
        $branch = $this->branches->findOrFail($id);

        if ($branch->warehouses_count || $branch->employees_count) {
            throw ValidationException::withMessages(['branch' => __('This branch has :warehouses warehouse(s) and :employees employee(s). Move them to another branch first.', [
                'warehouses' => $branch->warehouses_count, 'employees' => $branch->employees_count,
            ])]);
        }

        $this->branches->delete($branch);
    }
}

<?php

namespace App\Modules\Auth\Repositories\Interfaces;

use Illuminate\Support\Collection;
use Spatie\Permission\Models\Role;

interface RoleRepositoryInterface
{
    public function allWithPermissions(): Collection;
    public function findWithPermissions(int $id): Role;
    public function named(array $names): Collection;
    public function create(string $name, array $permissions): Role;
    public function save(Role $role, string $name, array $permissions): Role;
    public function delete(Role $role): void;

    /** @return Collection<int, int> role id => number of users, in one company or in all of them */
    public function userCounts(?int $companyId = null): Collection;

    /** @return int[] ids of the companies where someone has this role */
    public function companiesUsing(int $roleId): array;
}

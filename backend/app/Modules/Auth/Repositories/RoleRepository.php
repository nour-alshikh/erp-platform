<?php

namespace App\Modules\Auth\Repositories;

use App\Models\User;
use App\Modules\Auth\Repositories\Interfaces\RoleRepositoryInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Role;

class RoleRepository implements RoleRepositoryInterface
{
    private const GUARD = 'sanctum';

    public function allWithPermissions(): Collection
    {
        return $this->query()->orderBy('id')->get();
    }

    public function findWithPermissions(int $id): Role
    {
        return $this->query()->findOrFail($id);
    }

    public function named(array $names): Collection
    {
        return $this->query()->whereIn('name', $names)->get();
    }

    public function create(string $name, array $permissions): Role
    {
        return $this->save(new Role(['guard_name' => self::GUARD]), $name, $permissions);
    }

    public function save(Role $role, string $name, array $permissions): Role
    {
        $role->fill(['name' => $name])->save();
        $role->syncPermissions($permissions);

        return $role->load('permissions');
    }

    public function delete(Role $role): void
    {
        $role->delete();
    }

    public function userCounts(?int $companyId = null): Collection
    {
        return DB::table('model_has_roles as r')
            ->join('users as u', 'u.id', '=', 'r.model_id')
            ->where('r.model_type', (new User())->getMorphClass())
            ->whereNull('u.deleted_at')
            ->when($companyId, fn ($q) => $q->where('r.company_id', $companyId))
            ->groupBy('r.role_id')
            ->selectRaw('r.role_id, COUNT(DISTINCT u.id) as total')
            ->pluck('total', 'role_id')
            ->map(fn ($total) => (int) $total);
    }

    public function companiesUsing(int $roleId): array
    {
        return DB::table('model_has_roles')->where('role_id', $roleId)->distinct()->pluck('company_id')->all();
    }

    private function query()
    {
        return Role::query()->with('permissions')->where('guard_name', self::GUARD);
    }
}

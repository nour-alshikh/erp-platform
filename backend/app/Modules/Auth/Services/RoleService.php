<?php

namespace App\Modules\Auth\Services;

use App\Base\BaseService;
use App\Models\User;
use App\Modules\Auth\Repositories\Interfaces\RoleRepositoryInterface;
use App\Modules\Auth\Support\Permissions;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;

class RoleService extends BaseService
{
    public function __construct(private readonly RoleRepositoryInterface $roles) {}

    public function list(): Collection
    {
        $counts = $this->roles->userCounts();

        return $this->roles->allWithPermissions()
            ->each(fn (Role $role) => $role->setAttribute('users_count', $counts[$role->id] ?? 0));
    }

    public function create(array $data, User $actor): Role
    {
        $permissions = Permissions::withViews($data['permissions']);
        $this->assertHolds($actor, $permissions);

        return DB::transaction(fn () => $this->roles->create($data['name'], $permissions));
    }

    public function update(int $id, array $data, User $actor): Role
    {
        $role        = $this->findEditable($id, $actor);
        $permissions = Permissions::withViews($data['permissions']);
        $this->assertHolds($actor, $permissions);

        return DB::transaction(fn () => $this->roles->save($role, $data['name'], $permissions));
    }

    public function delete(int $id, User $actor): void
    {
        $role  = $this->findEditable($id, $actor);
        $users = $this->roles->userCounts()[$role->id] ?? 0;

        if ($users > 0) {
            throw ValidationException::withMessages(['role' => __('This role is used by :count user(s). Give them another role first.', ['count' => $users])]);
        }

        $this->roles->delete($role);
    }

    /** Nobody can give a role that allows more than they are allowed themselves. */
    public function assertCanAssign(User $actor, array $roleNames): void
    {
        $this->assertHolds($actor, $this->roles->named($roleNames)->flatMap(fn (Role $r) => $r->permissions->pluck('name'))->all(), 'roles');
    }

    private function findEditable(int $id, User $actor): Role
    {
        $role = $this->roles->findWithPermissions($id);

        if ($role->name === Permissions::SUPER_ADMIN) {
            throw ValidationException::withMessages(['role' => __('The Super Admin role always has every permission and cannot be changed.')]);
        }
        $this->assertHolds($actor, $role->permissions->pluck('name')->all());

        return $role;
    }

    private function assertHolds(User $actor, array $permissions, string $field = 'permissions'): void
    {
        if (array_diff($permissions, $actor->getAllPermissions()->pluck('name')->all())) {
            throw ValidationException::withMessages([$field => __('You cannot give or change permissions that you do not have yourself.')]);
        }
    }
}

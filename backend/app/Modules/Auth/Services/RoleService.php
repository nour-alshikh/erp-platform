<?php

namespace App\Modules\Auth\Services;

use App\Base\BaseService;
use App\Models\User;
use App\Modules\Auth\Repositories\Interfaces\RoleRepositoryInterface;
use App\Modules\Auth\Repositories\Interfaces\UserRepositoryInterface;
use App\Modules\Auth\Support\Permissions;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;

class RoleService extends BaseService
{
    public function __construct(
        private readonly RoleRepositoryInterface $roles,
        private readonly UserRepositoryInterface $users,
    ) {}

    /** The roles are shared by all companies. Only the users of this one are counted. */
    public function list(int $companyId): Collection
    {
        $counts = $this->roles->userCounts($companyId);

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
        $this->assertHoldsEverywhere($role, $permissions, $actor);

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

    /**
     * A change reaches every company that uses the role. Without this check, someone could add a company of
     * their own, where they may do anything, and use it to give themselves more in the others.
     */
    private function assertHoldsEverywhere(Role $role, array $permissions, User $actor): void
    {
        $needed = [...$role->permissions->pluck('name'), ...$permissions];

        foreach ($this->roles->companiesUsing($role->id) as $companyId) {
            if (array_diff($needed, $this->users->permissionsIn($actor, $companyId)->all())) {
                throw ValidationException::withMessages(['role' => __('This role is also used in another company where you do not have these permissions. Create a new role instead.')]);
            }
        }
    }

    private function assertHolds(User $actor, array $permissions, string $field = 'permissions'): void
    {
        if (array_diff($permissions, $actor->getAllPermissions()->pluck('name')->all())) {
            throw ValidationException::withMessages([$field => __('You cannot give or change permissions that you do not have yourself.')]);
        }
    }
}

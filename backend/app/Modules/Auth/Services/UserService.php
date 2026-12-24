<?php

namespace App\Modules\Auth\Services;

use App\Base\BaseService;
use App\Models\User;
use App\Modules\Auth\Repositories\Interfaces\UserRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class UserService extends BaseService
{
    public function __construct(
        private readonly UserRepositoryInterface $users,
        private readonly RoleService $roles,
    ) {}

    public function list(int $companyId): Collection
    {
        return $this->users->allForCompany($companyId);
    }

    public function get(int $id, int $companyId): User
    {
        return $this->users->findForCompany($id, $companyId);
    }

    public function create(array $data, User $actor): User
    {
        $this->roles->assertCanAssign($actor, $data['roles']);

        return DB::transaction(function () use ($data, $actor) {
            $user = $this->users->create([
                'company_id' => $actor->company_id,
                'name'       => $data['name'],
                'email'      => $data['email'],
                'password'   => $data['password'],
                'is_active'  => $data['is_active'] ?? true,
            ]);
            $this->users->syncRoles($user, $data['roles']);

            return $this->get($user->id, $actor->company_id);
        });
    }

    public function update(int $id, array $data, User $actor): User
    {
        $user = $this->findManageable($id, $actor);

        if ($user->is($actor)) {
            $this->assertKeepsOwnAccess($user, $data);
        }
        $this->roles->assertCanAssign($actor, $data['roles']);

        return DB::transaction(function () use ($user, $data, $actor) {
            $newPassword = $data['password'] ?? null;

            $this->users->update($user, [
                'name'      => $data['name'],
                'email'     => $data['email'],
                'is_active' => $data['is_active'],
            ] + ($newPassword ? ['password' => $newPassword] : []));
            $this->users->syncRoles($user, $data['roles']);

            // is_active and the password are only checked at login, so open sessions must be ended here.
            if ($newPassword || ! $data['is_active']) {
                $this->users->revokeTokens($user);
            }

            return $this->get($user->id, $actor->company_id);
        });
    }

    public function delete(int $id, User $actor): void
    {
        $user = $this->findManageable($id, $actor);

        if ($user->is($actor)) {
            throw ValidationException::withMessages(['user' => __('You cannot delete your own account.')]);
        }

        DB::transaction(function () use ($user) {
            $this->users->revokeTokens($user);
            $this->users->delete($user);
        });
    }

    /** The user changing their own password. Other devices are signed out. */
    public function changePassword(User $user, string $password, ?int $currentTokenId): void
    {
        DB::transaction(function () use ($user, $password, $currentTokenId) {
            $this->users->update($user, ['password' => $password]);
            $this->users->revokeTokens($user, $currentTokenId);
        });
    }

    /** Someone with manage-users must not take over an account that can do more than they can. */
    private function findManageable(int $id, User $actor): User
    {
        $user = $this->get($id, $actor->company_id);

        if ($user->getAllPermissions()->pluck('name')->diff($actor->getAllPermissions()->pluck('name'))->isNotEmpty()) {
            throw ValidationException::withMessages(['user' => __('This user has permissions you do not have, so you cannot change the account.')]);
        }

        return $user;
    }

    /** Stops an administrator from locking themselves out, so one always remains. */
    private function assertKeepsOwnAccess(User $user, array $data): void
    {
        $error = match (true) {
            ! $data['is_active'] => ['is_active' => __('You cannot deactivate your own account.')],
            $user->getRoleNames()->sort()->values()->all() !== collect($data['roles'])->sort()->values()->all()
                                 => ['roles' => __('You cannot change your own roles.')],
            ! empty($data['password']) => ['password' => __('Change your own password from My Account.')],
            default              => null,
        };

        if ($error) {
            throw ValidationException::withMessages($error);
        }
    }
}

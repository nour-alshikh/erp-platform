<?php

namespace App\Modules\Auth\Repositories;

use App\Base\BaseRepository;
use App\Models\User;
use App\Modules\Auth\Repositories\Interfaces\UserRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

/** User has no company scope (login runs before there is a user), so every query filters by company. */
class UserRepository extends BaseRepository implements UserRepositoryInterface
{
    private const RELATIONS = ['roles.permissions', 'permissions'];

    public function __construct(User $model)
    {
        parent::__construct($model);
    }

    public function allForCompany(int $companyId): Collection
    {
        return $this->model->with(self::RELATIONS)->where('company_id', $companyId)->orderBy('name')->get();
    }

    public function findForCompany(int $id, int $companyId): User
    {
        return $this->model->with(self::RELATIONS)->where('company_id', $companyId)->findOrFail($id);
    }

    public function create(array $data): User
    {
        return $this->model->create($data);
    }

    public function update(Model $user, array $data): User
    {
        $user->update($data);

        return $user;
    }

    public function delete(Model $user): bool
    {
        return (bool) $user->delete();
    }

    public function syncRoles(User $user, array $roles): void
    {
        $user->syncRoles($roles);
    }

    public function revokeTokens(User $user, ?int $exceptTokenId = null): void
    {
        $user->tokens()->when($exceptTokenId, fn ($q) => $q->whereKeyNot($exceptTokenId))->delete();
    }
}

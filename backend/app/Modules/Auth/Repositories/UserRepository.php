<?php

namespace App\Modules\Auth\Repositories;

use App\Base\BaseRepository;
use App\Models\User;
use App\Modules\Auth\Repositories\Interfaces\UserRepositoryInterface;
use App\Modules\Auth\Support\CompanyTeams;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection as BaseCollection;
use Laravel\Sanctum\PersonalAccessToken;

/** User has no company scope: a user can be in several companies, and login runs before there is one. */
class UserRepository extends BaseRepository implements UserRepositoryInterface
{
    private const RELATIONS = ['roles.permissions', 'permissions'];

    public function __construct(User $model)
    {
        parent::__construct($model);
    }

    public function allForCompany(int $companyId): Collection
    {
        return $this->inCompany($companyId)->orderBy('name')->get();
    }

    public function findForCompany(int $id, int $companyId): User
    {
        return $this->inCompany($companyId)->findOrFail($id);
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

    // ── Companies ─────────────────────────────────────────────────────────────

    public function openCompanies(User $user): Collection
    {
        return $user->companies()->where('companies.is_active', true)->orderBy('companies.name')->get();
    }

    public function canOpen(User $user, int $companyId): bool
    {
        return $user->companies()->where('companies.is_active', true)->whereKey($companyId)->exists();
    }

    public function openCompany(User $user, PersonalAccessToken $token, int $companyId): User
    {
        $token->forceFill(['company_id' => $companyId])->save();
        $user->update(['company_id' => $companyId]); // where the next login starts

        return $user->unsetRelation('roles')->unsetRelation('permissions');
    }

    public function companyIds(User $user): array
    {
        return $user->companies()->pluck('companies.id')->all();
    }

    /** Reads another copy of the user, so the roles already loaded on this one stay those of the active company. */
    public function permissionsIn(User $user, int $companyId): BaseCollection
    {
        return CompanyTeams::within($companyId, fn () => $this->model->findOrFail($user->id)->getAllPermissions()->pluck('name'));
    }

    public function outside(int $companyId, array $companyIds): Collection
    {
        return $this->model->orderBy('name')
            ->whereHas('companies', fn ($q) => $q->whereKey($companyIds))
            ->whereDoesntHave('companies', fn ($q) => $q->whereKey($companyId))
            ->get();
    }

    public function joinCompany(User $user, int $companyId, array $roles): void
    {
        $user->companies()->attach($companyId);
        CompanyTeams::within($companyId, fn () => $this->model->findOrFail($user->id)->syncRoles($roles));
    }

    public function leaveCompany(User $user, int $companyId): void
    {
        CompanyTeams::within($companyId, function () use ($user) {
            $user->roles()->detach();
            $user->permissions()->detach();
        });
        $user->tokens()->where('company_id', $companyId)->delete();
        $user->companies()->detach($companyId);

        if ($user->company_id === $companyId) {
            $user->update(['company_id' => $this->companyIds($user)[0] ?? $companyId]);
        }
    }

    private function inCompany(int $companyId): Builder
    {
        return $this->model->with(self::RELATIONS)->withCount('companies')
            ->whereHas('companies', fn ($q) => $q->whereKey($companyId));
    }
}

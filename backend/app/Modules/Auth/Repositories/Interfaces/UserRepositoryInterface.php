<?php

namespace App\Modules\Auth\Repositories\Interfaces;

use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection as BaseCollection;
use Laravel\Sanctum\PersonalAccessToken;

interface UserRepositoryInterface
{
    public function allForCompany(int $companyId): Collection;
    public function findForCompany(int $id, int $companyId): User;
    public function create(array $data): User;
    public function update(Model $user, array $data): User;
    public function delete(Model $user): bool;

    /** Sets the user's roles in the company being worked in. */
    public function syncRoles(User $user, array $roles): void;

    /** Signs the user out everywhere, except the given token. */
    public function revokeTokens(User $user, ?int $exceptTokenId = null): void;

    // ── Companies ─────────────────────────────────────────────────────────────

    /** Companies that are not closed. */
    public function openCompanies(User $user): Collection;
    public function canOpen(User $user, int $companyId): bool;
    public function openCompany(User $user, PersonalAccessToken $token, int $companyId): User;

    /** @return int[] closed companies too */
    public function companyIds(User $user): array;

    /** @return BaseCollection<int, string> names of what the user is allowed in this company */
    public function permissionsIn(User $user, int $companyId): BaseCollection;

    /** Users of any of these companies who are not in the given one yet. */
    public function outside(int $companyId, array $companyIds): Collection;
    public function joinCompany(User $user, int $companyId, array $roles): void;

    /** Ends the user's roles and logins in the company. */
    public function leaveCompany(User $user, int $companyId): void;
}

<?php

namespace App\Modules\Auth\Repositories\Interfaces;

use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

interface UserRepositoryInterface
{
    public function allForCompany(int $companyId): Collection;
    public function findForCompany(int $id, int $companyId): User;
    public function create(array $data): User;
    public function update(Model $user, array $data): User;
    public function delete(Model $user): bool;
    public function syncRoles(User $user, array $roles): void;

    /** Signs the user out everywhere, except the given token. */
    public function revokeTokens(User $user, ?int $exceptTokenId = null): void;
}

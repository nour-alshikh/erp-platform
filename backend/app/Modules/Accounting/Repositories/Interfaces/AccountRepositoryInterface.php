<?php

namespace App\Modules\Accounting\Repositories\Interfaces;

use App\Modules\Accounting\Models\Account;
use Illuminate\Database\Eloquent\Collection;

interface AccountRepositoryInterface
{
    public function all(): Collection;
    public function findOrFail(int $id): Account;
    public function create(array $data): Account;
    public function update(Account $account, array $data): Account;
    public function delete(Account $account): bool;
    public function roots(): Collection;
    public function findByCode(string $code, int $companyId): ?Account;
    public function find(int $id): ?\Illuminate\Database\Eloquent\Model;
}

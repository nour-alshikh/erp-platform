<?php

namespace App\Modules\POS\Repositories\Interfaces;

use App\Modules\POS\Models\PosReturn;
use App\Modules\POS\Models\PosSession;
use App\Modules\POS\Models\PosTransaction;
use Illuminate\Database\Eloquent\Collection;

interface PosReturnRepositoryInterface
{
    public function forSession(int $sessionId): Collection;
    public function findReceipt(string $number): PosTransaction;
    public function lockReceipt(int $id): PosTransaction;
    public function lock(int $id): PosReturn;
    public function lockSession(int $id): PosSession;
    public function lockOpenSession(int $userId): ?PosSession;
    public function createWithLines(array $data, array $lines): PosReturn;
    public function update(PosReturn $return, array $data): PosReturn;
    /** Negative cents are put back. */
    public function takeFromDrawer(PosSession $session, int $cents): void;
    public function nextNumber(int $companyId): string;
}

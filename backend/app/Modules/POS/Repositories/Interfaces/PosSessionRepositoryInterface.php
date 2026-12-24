<?php

namespace App\Modules\POS\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\POS\Models\PosSession;

interface PosSessionRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): PosSession;
    public function create(array $data): PosSession;
    public function update(PosSession $session, array $data): PosSession;
    public function totals(int $sessionId): array;
    public function activeForUser(int $userId): ?PosSession;
}

<?php

namespace App\Modules\Notifications\Repositories\Interfaces;

interface NotificationRepositoryInterface
{
    /** @return string[] */
    public function readKeys(int $userId): array;
    public function markRead(int $userId, int $companyId, array $keys): void;
    public function forget(int $userId, array $keys): void;
}

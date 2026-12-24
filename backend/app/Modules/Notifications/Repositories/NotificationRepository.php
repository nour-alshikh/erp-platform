<?php

namespace App\Modules\Notifications\Repositories;

use App\Modules\Notifications\Models\NotificationRead;
use App\Modules\Notifications\Repositories\Interfaces\NotificationRepositoryInterface;

class NotificationRepository implements NotificationRepositoryInterface
{
    public function readKeys(int $userId): array
    {
        return NotificationRead::where('user_id', $userId)->pluck('key')->all();
    }

    /** Two open tabs can send the same key at once, so existing ones are skipped by the database. */
    public function markRead(int $userId, int $companyId, array $keys): void
    {
        NotificationRead::insertOrIgnore(array_map(fn (string $key) => [
            'company_id' => $companyId, 'user_id' => $userId, 'key' => $key, 'created_at' => now(), 'updated_at' => now(),
        ], $keys));
    }

    /** Really deleted: the same alert can come back later, and it must be new again. */
    public function forget(int $userId, array $keys): void
    {
        NotificationRead::where('user_id', $userId)->whereIn('key', $keys)->forceDelete();
    }
}

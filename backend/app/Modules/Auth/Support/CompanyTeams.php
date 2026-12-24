<?php

namespace App\Modules\Auth\Support;

use Illuminate\Database\Eloquent\Model;
use Spatie\Permission\Contracts\PermissionsTeamResolver;

/** Tells the permission package which company's roles to use: the one the signed-in user is working in. */
final class CompanyTeams implements PermissionsTeamResolver
{
    private static ?int $companyId = null;

    /** Runs the callback with the roles of another company, or before anyone is signed in. */
    public static function within(int $companyId, callable $callback): mixed
    {
        $before          = self::$companyId;
        self::$companyId = $companyId;

        try {
            return $callback();
        } finally {
            self::$companyId = $before;
        }
    }

    public function getPermissionsTeamId(): ?int
    {
        return self::$companyId ?? auth()->user()?->company_id;
    }

    public function setPermissionsTeamId($id): void
    {
        self::$companyId = $id instanceof Model ? $id->getKey() : $id;
    }
}

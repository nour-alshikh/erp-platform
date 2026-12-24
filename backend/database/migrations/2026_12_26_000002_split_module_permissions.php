<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

/**
 * Creating, editing and deleting records only needed the module's view permission. They now have
 * their own permissions, given to every role that could already do it, so no role changes.
 */
return new class extends Migration
{
    private const GUARD = 'sanctum';

    private const MODULES = ['hr', 'accounting', 'inventory', 'sales', 'purchasing'];

    private const SETTINGS = ['manage-users', 'manage-company'];

    /** Never checked by any route; create / edit / delete replace them. */
    private const UNUSED = ['manage-products', 'manage-customers'];

    public function up(): void
    {
        DB::transaction(function () {
            foreach (self::MODULES as $module) {
                $holders = $this->roleIds("view-{$module}");

                foreach (['create', 'edit', 'delete'] as $action) {
                    $this->grant("{$action}-{$module}", $holders);
                }
            }

            $admins = DB::table('roles')->where('guard_name', self::GUARD)->where('name', 'Super Admin')->pluck('id');
            foreach (self::SETTINGS as $name) {
                $this->grant($name, $admins);
            }

            $this->delete(self::UNUSED);
        });

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        DB::transaction(function () {
            $this->grant('manage-products', $this->roleIds('create-inventory'));
            $this->grant('manage-customers', $this->roleIds('create-sales'));

            $names = self::SETTINGS;
            foreach (self::MODULES as $module) {
                array_push($names, "create-{$module}", "edit-{$module}", "delete-{$module}");
            }
            $this->delete($names);
        });

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    private function roleIds(string $permission)
    {
        return DB::table('role_has_permissions as rp')
            ->join('permissions as p', 'p.id', '=', 'rp.permission_id')
            ->where('p.guard_name', self::GUARD)->where('p.name', $permission)
            ->pluck('rp.role_id');
    }

    private function grant(string $name, $roleIds): void
    {
        DB::table('permissions')->insertOrIgnore([
            'name' => $name, 'guard_name' => self::GUARD, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $id = DB::table('permissions')->where('name', $name)->where('guard_name', self::GUARD)->value('id');

        DB::table('role_has_permissions')->insertOrIgnore(
            $roleIds->map(fn ($roleId) => ['permission_id' => $id, 'role_id' => $roleId])->all()
        );
    }

    private function delete(array $names): void
    {
        DB::table('permissions')->where('guard_name', self::GUARD)->whereIn('name', $names)->delete();
    }
};

<?php

namespace Database\Seeders;

use App\Modules\Auth\Support\Permissions;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

class RolePermissionSeeder extends Seeder
{
    public function run(): void
    {
        app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();

        foreach (Permissions::all() as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'sanctum']);
        }

        $full = fn (string $module) => ["view-$module", "create-$module", "edit-$module", "delete-$module"];

        $roles = [
            Permissions::SUPER_ADMIN => Permissions::all(),
            'HR Manager'  => [...$full('hr'), 'manage-employees', 'manage-payroll'],
            'Accountant'  => [...$full('accounting'), 'manage-journals', 'view-reports'],
            'Warehouse'   => [...$full('inventory'), 'manage-stock'],
            'Sales Rep'   => [...$full('sales'), 'manage-invoices', 'use-pos', 'view-inventory'],
            'Purchasing'  => [...$full('purchasing'), ...$full('inventory'), 'manage-vendors'],
            'Viewer'      => ['view-reports'],
        ];

        foreach ($roles as $roleName => $rolePermissions) {
            $role = Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'sanctum']);

            // Roles can be edited on the roles screen, so seeding again must not undo that.
            if ($role->wasRecentlyCreated || $roleName === Permissions::SUPER_ADMIN) {
                $role->syncPermissions($rolePermissions);
            }
        }
    }
}

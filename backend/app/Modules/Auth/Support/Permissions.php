<?php

namespace App\Modules\Auth\Support;

/** Every permission in the system, grouped the way the roles screen shows them. */
final class Permissions
{
    public const SUPER_ADMIN = 'Super Admin';

    /** `view` opens the module, so every other permission in the same module needs it. */
    public const MODULES = [
        'hr' => [
            'label'   => 'HR',
            'actions' => ['view' => 'view-hr', 'create' => 'create-hr', 'edit' => 'edit-hr', 'delete' => 'delete-hr'],
            'extra'   => [
                'manage-employees' => 'Approve leaves, leave types and manual attendance',
                'manage-payroll'   => 'Run and approve payroll',
            ],
        ],
        'accounting' => [
            'label'   => 'Accounting',
            'actions' => ['view' => 'view-accounting', 'create' => 'create-accounting', 'edit' => 'edit-accounting', 'delete' => 'delete-accounting'],
            'extra'   => ['manage-journals' => 'Post entries, receipts, payments and opening balances, and reconcile the bank'],
        ],
        'inventory' => [
            'label'   => 'Inventory',
            'actions' => ['view' => 'view-inventory', 'create' => 'create-inventory', 'edit' => 'edit-inventory', 'delete' => 'delete-inventory'],
            'extra'   => ['manage-stock' => 'Stock in, out and transfer'],
        ],
        'sales' => [
            'label'   => 'Sales',
            'actions' => ['view' => 'view-sales', 'create' => 'create-sales', 'edit' => 'edit-sales', 'delete' => 'delete-sales'],
            'extra'   => ['manage-invoices' => 'Convert to orders, confirm and cancel invoices, take payments and returns', 'override-credit-limit' => 'Confirm invoices over the customer’s credit limit'],
        ],
        'purchasing' => [
            'label'   => 'Purchasing',
            'actions' => ['view' => 'view-purchasing', 'create' => 'create-purchasing', 'edit' => 'edit-purchasing', 'delete' => 'delete-purchasing'],
            'extra'   => ['manage-vendors' => 'Confirm goods received, return goods and pay bills'],
        ],
        'pos' => [
            'label'   => 'POS',
            'actions' => ['view' => 'use-pos'],
            'extra'   => ['manage-pos-sessions' => 'See all sessions, void sales and take returns'],
        ],
        'reports' => [
            'label'   => 'Reports',
            'actions' => ['view' => 'view-reports'],
            'extra'   => [],
        ],
        'settings' => [
            'label'   => 'Settings',
            'actions' => [],
            'extra'   => [
                'manage-users'   => 'Manage users and roles',
                'manage-company' => 'Edit company settings and branches',
                'manage-companies' => 'Add and close companies',
                'view-activity'  => 'See who changed what and when',
            ],
        ],
    ];

    /** @return string[] */
    public static function all(): array
    {
        return array_merge(...array_values(array_map(self::ofModule(...), self::MODULES)));
    }

    /** Adds the view permission of every module that has another permission chosen. */
    public static function withViews(array $names): array
    {
        foreach (self::MODULES as $module) {
            if (isset($module['actions']['view']) && array_intersect(self::ofModule($module), $names)) {
                $names[] = $module['actions']['view'];
            }
        }

        return array_values(array_unique($names));
    }

    private static function ofModule(array $module): array
    {
        return [...array_values($module['actions']), ...array_keys($module['extra'])];
    }
}

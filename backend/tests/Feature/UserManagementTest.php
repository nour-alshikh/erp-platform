<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\User;
use App\Modules\Auth\Support\CompanyTeams;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Spatie\Permission\Models\Role;
use Tests\Concerns\ChecksAccounting;
use Tests\TestCase;

class UserManagementTest extends TestCase
{
    use ChecksAccounting, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    // ── Users ─────────────────────────────────────────────────────────────────

    public function test_admin_creates_a_user_who_can_sign_in_with_their_role(): void
    {
        $admin = $this->actAs('admin@erp.test');
        $this->postJson('/api/auth/users', $this->user())
            ->assertCreated()
            ->assertJsonPath('data.roles', ['Accountant'])
            ->assertJsonMissingPath('data.password');
        $this->assertSame($admin->company_id, User::where('email', 'sara@erp.test')->value('company_id'));

        $this->postJson('/api/auth/users', $this->user())->assertJsonValidationErrors('email');
        $this->postJson('/api/auth/users', ['password' => 'short', 'roles' => []] + $this->user())->assertJsonValidationErrors(['password', 'roles']);

        $permissions = $this->login('sara@erp.test', 'secret-123')->assertOk()->json('data.user.permissions');
        $this->assertContains('view-accounting', $permissions);
        $this->assertNotContains('view-hr', $permissions);
    }

    public function test_deactivating_or_deleting_a_user_ends_their_sessions(): void
    {
        $user  = User::where('email', 'hr@erp.test')->firstOrFail();
        $data  = ['name' => $user->name, 'email' => $user->email, 'roles' => ['HR Manager']];
        $token = $this->login($user->email, 'password')->json('data.token');

        $this->actAs('admin@erp.test');
        $this->putJson("/api/auth/users/{$user->id}", $data + ['is_active' => false])->assertOk()->assertJsonPath('data.is_active', false);
        $this->assertTokenRejected($token);
        $this->login($user->email, 'password')->assertForbidden();

        $this->actAs('admin@erp.test');
        $this->putJson("/api/auth/users/{$user->id}", $data + ['is_active' => true, 'password' => 'new-secret-1'])->assertOk();
        $this->login($user->email, 'password')->assertUnauthorized();
        $token = $this->login($user->email, 'new-secret-1')->assertOk()->json('data.token');

        $this->actAs('admin@erp.test');
        $this->deleteJson("/api/auth/users/{$user->id}")->assertNoContent();
        $this->assertTokenRejected($token);
        $this->login($user->email, 'new-secret-1')->assertUnauthorized();
    }

    public function test_admin_cannot_lock_themselves_out(): void
    {
        $admin = $this->actAs('admin@erp.test');
        $url   = "/api/auth/users/{$admin->id}";
        $data  = ['name' => 'Boss', 'email' => $admin->email, 'roles' => ['Super Admin'], 'is_active' => true];

        $this->putJson($url, ['is_active' => false] + $data)->assertJsonValidationErrors('is_active');
        $this->putJson($url, ['roles' => ['Viewer']] + $data)->assertJsonValidationErrors('roles');
        $this->deleteJson($url)->assertJsonValidationErrors('user');
        $this->putJson($url, $data)->assertOk()->assertJsonPath('data.name', 'Boss');
    }

    public function test_a_user_manager_cannot_give_or_take_over_more_access_than_they_have(): void
    {
        $manager = $this->userManager();
        $admin   = User::where('email', 'admin@erp.test')->firstOrFail();
        $hr      = User::where('email', 'hr@erp.test')->firstOrFail();

        // Resetting an administrator's password would be a way to become one.
        $this->putJson("/api/auth/users/{$admin->id}", [
            'name' => 'x', 'email' => $admin->email, 'is_active' => true, 'password' => 'taken-over-1', 'roles' => ['Super Admin'],
        ])->assertJsonValidationErrors('user');
        $this->deleteJson("/api/auth/users/{$admin->id}")->assertJsonValidationErrors('user');

        $this->postJson('/api/auth/users', ['roles' => ['Super Admin']] + $this->user())->assertJsonValidationErrors('roles');
        $this->postJson('/api/auth/users', ['roles' => ['HR Manager']] + $this->user())->assertCreated();
        $this->deleteJson("/api/auth/users/{$hr->id}")->assertNoContent();

        // The same through roles.
        $this->postJson('/api/auth/roles', ['name' => 'Sneaky', 'permissions' => ['manage-company']])->assertJsonValidationErrors('permissions');
        $this->putJson('/api/auth/roles/'.$this->role('Accountant'), ['name' => 'Accountant', 'permissions' => ['view-hr']])->assertJsonValidationErrors('permissions');
        $this->putJson('/api/auth/roles/'.$this->role('User Manager'), ['name' => 'User Manager', 'permissions' => ['manage-users', 'view-sales']])->assertJsonValidationErrors('permissions');
        $this->assertFalse($manager->fresh()->can('view-sales'));
    }

    public function test_users_of_another_company_are_hidden(): void
    {
        $other = Company::create(['name' => 'Other']);
        $user  = User::factory()->create(['company_id' => $other->id]);

        $this->actAs('admin@erp.test');
        $this->getJson('/api/auth/users')->assertOk()->assertJsonCount(3, 'data');
        $this->getJson("/api/auth/users/{$user->id}")->assertNotFound();
        $this->deleteJson("/api/auth/users/{$user->id}")->assertNotFound();
    }

    public function test_a_user_changes_their_own_password(): void
    {
        [$here, $elsewhere] = [
            $this->login('hr@erp.test', 'password')->json('data.token'),
            $this->login('hr@erp.test', 'password')->json('data.token'),
        ];
        $change = function (array $data) use ($here) {
            $this->app['auth']->forgetGuards();

            return $this->withToken($here)->putJson('/api/auth/password', $data);
        };
        $new = ['password' => 'better-secret', 'password_confirmation' => 'better-secret'];

        $change(['current_password' => 'wrong'] + $new)->assertJsonValidationErrors('current_password');
        $change(['current_password' => 'password', 'password_confirmation' => 'typo'] + $new)->assertJsonValidationErrors('password');
        $change(['current_password' => 'password'] + $new)->assertNoContent();

        $this->app['auth']->forgetGuards();
        $this->withToken($here)->getJson('/api/auth/me')->assertOk();
        $this->assertTokenRejected($elsewhere);
        $this->login('hr@erp.test', 'better-secret')->assertOk();
    }

    // ── Roles ─────────────────────────────────────────────────────────────────

    public function test_a_new_role_allows_only_what_was_chosen(): void
    {
        $this->actAs('admin@erp.test');
        $this->postJson('/api/auth/roles', ['name' => 'Clerk', 'permissions' => ['create-sales']])
            ->assertCreated()
            ->assertJsonPath('data.permissions', fn ($names) => collect($names)->sort()->values()->all() === ['create-sales', 'view-sales']);
        $this->postJson('/api/auth/users', ['roles' => ['Clerk']] + $this->user())->assertCreated();

        $this->actAs('sara@erp.test');
        $id = $this->postJson('/api/sales/customers', ['name' => 'New'])->assertCreated()->json('data.id');
        $this->putJson("/api/sales/customers/$id", ['name' => 'Changed'])->assertForbidden();
        $this->deleteJson("/api/sales/customers/$id")->assertForbidden();
        $this->getJson('/api/inventory/products')->assertForbidden();

        $this->actAs('admin@erp.test');
        $this->putJson('/api/auth/roles/'.$this->role('Clerk'), ['name' => 'Clerk', 'permissions' => ['view-sales', 'edit-sales']])->assertOk();

        $this->actAs('sara@erp.test');
        $this->postJson('/api/sales/customers', ['name' => 'Another'])->assertForbidden();
        $this->putJson("/api/sales/customers/$id", ['name' => 'Changed'])->assertOk();
    }

    public function test_locked_and_used_roles_are_protected(): void
    {
        $this->actAs('admin@erp.test');
        $this->getJson('/api/auth/roles')->assertOk()->assertJsonCount(7, 'data')
            ->assertJsonPath('data.0.is_locked', true)->assertJsonPath('data.0.users_count', 1);

        $locked = '/api/auth/roles/'.$this->role('Super Admin');
        $this->putJson($locked, ['name' => 'Super Admin', 'permissions' => ['view-hr']])->assertJsonValidationErrors('role');
        $this->deleteJson($locked)->assertJsonValidationErrors('role');
        $this->deleteJson('/api/auth/roles/'.$this->role('Accountant'))->assertJsonValidationErrors('role');
        $this->deleteJson('/api/auth/roles/'.$this->role('Viewer'))->assertNoContent();
        $this->postJson('/api/auth/roles', ['name' => 'Accountant', 'permissions' => ['view-hr']])->assertJsonValidationErrors('name');
        $this->postJson('/api/auth/roles', ['name' => 'Odd', 'permissions' => ['no-such-thing']])->assertJsonValidationErrors('permissions.0');
    }

    public function test_each_seeded_role_opens_only_its_modules(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class); // one request per role and module
        $modules = [
            'view-hr'         => '/api/hr/employees',
            'view-accounting' => '/api/accounting/accounts',
            'view-inventory'  => '/api/inventory/products',
            'view-sales'      => '/api/sales/customers',
            'view-purchasing' => '/api/purchasing/vendors',
            'use-pos'         => '/api/pos/sessions/current',
            'view-reports'    => '/api/reports/kpis',
            'manage-users'    => '/api/auth/users',
        ];
        $roles = [
            'Super Admin' => array_keys($modules),
            'HR Manager'  => ['view-hr'],
            'Accountant'  => ['view-accounting', 'view-reports'],
            'Warehouse'   => ['view-inventory'],
            'Sales Rep'   => ['view-sales', 'use-pos', 'view-inventory'],
            'Purchasing'  => ['view-purchasing', 'view-inventory'],
            'Viewer'      => ['view-reports'],
        ];
        $user = User::where('email', 'hr@erp.test')->firstOrFail();

        foreach ($roles as $role => $allowed) {
            CompanyTeams::within($user->company_id, fn () => $user->syncRoles([$role]));
            $this->actAs($user->email);

            foreach ($modules as $permission => $url) {
                $expected = in_array($permission, $allowed, true) ? 200 : 403;
                $this->assertSame($expected, $this->getJson($url)->status(), "$role → $url");
            }
        }
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function user(): array
    {
        return ['name' => 'Sara', 'email' => 'sara@erp.test', 'password' => 'secret-123', 'roles' => ['Accountant']];
    }

    /** Signs in someone who manages users and HR, but nothing else. */
    private function userManager(): User
    {
        $this->actAs('admin@erp.test');
        $permissions = [...Role::findByName('HR Manager', 'sanctum')->permissions->pluck('name'), 'manage-users'];
        $this->postJson('/api/auth/roles', ['name' => 'User Manager', 'permissions' => $permissions])->assertCreated();
        $this->postJson('/api/auth/users', ['email' => 'manager@erp.test', 'roles' => ['User Manager']] + $this->user())->assertCreated();

        return $this->actAs('manager@erp.test');
    }

    private function role(string $name): int
    {
        return Role::findByName($name, 'sanctum')->id;
    }

    private function login(string $email, string $password)
    {
        return $this->postJson('/api/auth/login', compact('email', 'password'));
    }

    private function assertTokenRejected(string $token): void
    {
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/auth/me')->assertUnauthorized();
        $this->withoutToken();
    }
}

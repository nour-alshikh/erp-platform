<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

/**
 * A user can work in several companies, with different roles in each one. The company being worked in belongs
 * to the login (the token), so changing it on one device does not change it on another.
 * Branches divide one company: a warehouse, an employee and the lines of an entry can belong to a branch.
 */
return new class extends Migration
{
    private const GUARD = 'sanctum';

    private const PERMISSION = 'manage-companies';

    private const BRANCH_TABLES = ['warehouses' => 'location', 'employees' => 'position_id', 'vouchers' => 'notes', 'journal_lines' => 'account_id'];

    /** table => the column its key starts with */
    private const ACCESS_TABLES = ['model_has_roles' => 'role_id', 'model_has_permissions' => 'permission_id'];

    public function up(): void
    {
        // ── Companies of a user ──────────────────────────────────────────────
        Schema::create('company_user', function (Blueprint $table) {
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestamps();
            $table->primary(['company_id', 'user_id']);
        });
        DB::statement('INSERT INTO company_user (company_id, user_id, created_at, updated_at)
            SELECT company_id, id, NOW(), NOW() FROM users WHERE company_id IS NOT NULL');

        Schema::table('personal_access_tokens', function (Blueprint $table) {
            $table->foreignId('company_id')->nullable()->after('tokenable_id')->constrained()->cascadeOnDelete();
        });
        DB::statement('UPDATE personal_access_tokens t JOIN users u ON u.id = t.tokenable_id SET t.company_id = u.company_id');

        // ── Roles are given per company. The roles themselves are shared, so roles.company_id stays empty. ──
        Schema::table('roles', fn (Blueprint $table) => $table->unsignedBigInteger('company_id')->nullable()->after('id')->index());

        foreach (self::ACCESS_TABLES as $name => $column) {
            Schema::table($name, function (Blueprint $table) use ($column) {
                $table->unsignedBigInteger('company_id')->nullable()->first();
                $table->index($column); // the foreign key was using the primary key
            });
            DB::statement("UPDATE {$name} m JOIN users u ON u.id = m.model_id SET m.company_id = u.company_id");
            DB::table($name)->whereNull('company_id')->delete(); // users without a company cannot open anything
            Schema::table($name, function (Blueprint $table) use ($column) {
                $table->dropPrimary();
                $table->unsignedBigInteger('company_id')->nullable(false)->change();
                $table->primary(['company_id', $column, 'model_id', 'model_type']);
                $table->foreign('company_id')->references('id')->on('companies')->cascadeOnDelete();
            });
        }

        // ── Branches ─────────────────────────────────────────────────────────
        Schema::create('branches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('address', 500)->nullable();
            $table->string('phone', 50)->nullable();
            $table->timestamps();
            $table->softDeletes();
        });
        foreach (self::BRANCH_TABLES as $name => $after) {
            Schema::table($name, fn (Blueprint $table) => $table->foreignId('branch_id')->nullable()->after($after)->constrained()->nullOnDelete());
        }

        // Receipts are counted per company, so two companies have the same numbers.
        Schema::table('pos_transactions', function (Blueprint $table) {
            $table->dropUnique(['transaction_number']);
            $table->unique(['company_id', 'transaction_number']);
        });

        $this->addPermission();
    }

    public function down(): void
    {
        DB::table('permissions')->where('guard_name', self::GUARD)->where('name', self::PERMISSION)->delete();

        Schema::table('pos_transactions', function (Blueprint $table) {
            if (! Schema::hasIndex('pos_transactions', ['company_id'])) {
                $table->index('company_id'); // for the foreign key, which may be using the key below
            }
            $table->dropUnique(['company_id', 'transaction_number']);
            $table->unique('transaction_number');
        });

        foreach (array_keys(self::BRANCH_TABLES) as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropConstrainedForeignId('branch_id'));
        }
        Schema::dropIfExists('branches');

        foreach (self::ACCESS_TABLES as $name => $column) {
            // Only the roles in the company the user was working in are kept.
            DB::statement("DELETE m FROM {$name} m JOIN users u ON u.id = m.model_id WHERE u.company_id IS NULL OR u.company_id <> m.company_id");
            Schema::table($name, function (Blueprint $table) use ($column) {
                $table->dropForeign(['company_id']);
                $table->dropPrimary();
                $table->dropColumn('company_id');
                $table->primary([$column, 'model_id', 'model_type']);
                $table->dropIndex([$column]);
            });
        }
        Schema::table('roles', function (Blueprint $table) {
            $table->dropIndex(['company_id']);
            $table->dropColumn('company_id');
        });
        Schema::table('personal_access_tokens', fn (Blueprint $table) => $table->dropConstrainedForeignId('company_id'));
        Schema::dropIfExists('company_user');

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    private function addPermission(): void
    {
        DB::table('permissions')->insertOrIgnore(['name' => self::PERMISSION, 'guard_name' => self::GUARD, 'created_at' => now(), 'updated_at' => now()]);
        $id = DB::table('permissions')->where('name', self::PERMISSION)->where('guard_name', self::GUARD)->value('id');

        foreach (DB::table('roles')->where('guard_name', self::GUARD)->where('name', 'Super Admin')->pluck('id') as $roleId) {
            DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $id, 'role_id' => $roleId]);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};

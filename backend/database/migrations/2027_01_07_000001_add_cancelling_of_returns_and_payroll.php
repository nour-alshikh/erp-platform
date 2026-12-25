<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

/** Returns can be cancelled, an approved payroll can go back to a draft, and sales reps can choose products. */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['return_notes', 'pos_returns'] as $table) {
            Schema::table($table, fn (Blueprint $t) => $t->date('cancelled_on')->nullable()->after('date'));
        }

        // The entry of the last approval: a payroll can be approved, cancelled and approved again.
        Schema::table('payroll_runs', function (Blueprint $table) {
            $table->foreignId('journal_entry_id')->nullable()->after('paid_from')->constrained()->nullOnDelete();
        });
        $entries = DB::table('journal_entries')->where('source_type', 'payroll_run')->where('status', 'posted')
            ->groupBy('source_id')->selectRaw('source_id, MAX(id) as id')->pluck('id', 'source_id');
        foreach ($entries as $runId => $entryId) {
            DB::table('payroll_runs')->where('id', $runId)->where('status', 'approved')->update(['journal_entry_id' => $entryId]);
        }

        $this->letSalesRepsSeeProducts();
    }

    /** Quotations and the cashier screen need the list of products. New installations get it from the seeder. */
    private function letSalesRepsSeeProducts(): void
    {
        $permission = DB::table('permissions')->where('name', 'view-inventory')->where('guard_name', 'sanctum')->value('id');
        $roles      = DB::table('roles')->where('name', 'Sales Rep')->where('guard_name', 'sanctum')->pluck('id');

        foreach ($permission ? $roles : [] as $role) {
            DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $permission, 'role_id' => $role]);
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    /** The permission stays: by then it may have been given on the roles screen. */
    public function down(): void
    {
        Schema::table('payroll_runs', fn (Blueprint $table) => $table->dropConstrainedForeignId('journal_entry_id'));

        foreach (['return_notes', 'pos_returns'] as $table) {
            Schema::table($table, fn (Blueprint $t) => $t->dropColumn('cancelled_on'));
        }
    }
};

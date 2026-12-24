<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const PERMISSION = ['name' => 'view-activity', 'guard_name' => 'sanctum'];

    public function up(): void
    {
        Schema::create('activity_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('event', 20);        // created, updated, confirmed, cancelled, deleted
            $table->string('subject_type', 40); // invoice, voucher, purchase_order...
            $table->unsignedBigInteger('subject_id');
            $table->string('label');            // the number or name of the record when it changed
            $table->json('old')->nullable();
            $table->json('new')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['company_id', 'created_at']);
            $table->index(['company_id', 'subject_type', 'subject_id']);
        });

        DB::table('permissions')->insertOrIgnore(self::PERMISSION + ['created_at' => now(), 'updated_at' => now()]);
        $permission = DB::table('permissions')->where(self::PERMISSION)->value('id');
        $admins     = DB::table('roles')->where('guard_name', 'sanctum')->where('name', 'Super Admin')->pluck('id');

        DB::table('role_has_permissions')->insertOrIgnore(
            $admins->map(fn ($role) => ['permission_id' => $permission, 'role_id' => $role])->all()
        );
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        DB::table('permissions')->where(self::PERMISSION)->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        Schema::dropIfExists('activity_logs');
    }
};

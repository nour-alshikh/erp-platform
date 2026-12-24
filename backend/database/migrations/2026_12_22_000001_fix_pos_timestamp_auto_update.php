<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * On MariaDB / MySQL with explicit_defaults_for_timestamp=OFF (XAMPP default), the first
 * NOT NULL TIMESTAMP column of a table silently gets ON UPDATE CURRENT_TIMESTAMP, so
 * closing a POS session overwrote opened_at and voiding a sale overwrote its date.
 * DATETIME columns never auto-update.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pos_sessions', function (Blueprint $table) {
            $table->dateTime('opened_at')->change();
        });

        Schema::table('pos_transactions', function (Blueprint $table) {
            $table->dateTime('date')->change();
        });
    }

    public function down(): void
    {
        Schema::table('pos_sessions', function (Blueprint $table) {
            $table->timestamp('opened_at')->change();
        });

        Schema::table('pos_transactions', function (Blueprint $table) {
            $table->timestamp('date')->change();
        });
    }
};

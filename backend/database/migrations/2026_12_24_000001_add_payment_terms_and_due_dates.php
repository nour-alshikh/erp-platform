<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->unsignedSmallInteger('payment_terms_days')->default(30)->after('credit_limit');
        });

        Schema::table('vendors', function (Blueprint $table) {
            $table->unsignedSmallInteger('payment_terms_days')->default(30)->after('phone');
        });

        // Agreed due date for the bill this GRN will create; null = use the vendor's terms.
        Schema::table('goods_received_notes', function (Blueprint $table) {
            $table->date('due_date')->nullable()->after('date');
        });

        // Bills used to be created without a due date, so they never showed as overdue.
        DB::table('vendor_bills')
            ->whereNull('due_date')
            ->update(['due_date' => DB::raw('DATE_ADD(`date`, INTERVAL 30 DAY)')]);
    }

    /** The due dates filled in on old bills are kept. */
    public function down(): void
    {
        Schema::table('goods_received_notes', fn (Blueprint $table) => $table->dropColumn('due_date'));
        Schema::table('vendors', fn (Blueprint $table) => $table->dropColumn('payment_terms_days'));
        Schema::table('customers', fn (Blueprint $table) => $table->dropColumn('payment_terms_days'));
    }
};

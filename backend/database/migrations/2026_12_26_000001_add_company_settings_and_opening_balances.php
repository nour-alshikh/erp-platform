<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', function (Blueprint $table) {
            $table->string('tax_number', 50)->nullable()->after('address');
            $table->string('logo_path')->nullable()->after('tax_number');
            $table->unsignedTinyInteger('fiscal_year_start_month')->default(1)->after('logo_path');
            // Set once, when the opening balances are saved.
            $table->date('opening_date')->nullable()->after('fiscal_year_start_month');
            $table->foreignId('opening_entry_id')->nullable()->after('opening_date')
                ->constrained('journal_entries')->nullOnDelete();
        });

        // Unpaid documents from before the system was used. They have no lines and are not sales or purchases made here.
        Schema::table('invoices', fn (Blueprint $table) => $table->boolean('is_opening')->default(false)->after('status'));
        Schema::table('vendor_bills', fn (Blueprint $table) => $table->boolean('is_opening')->default(false)->after('status'));
    }

    public function down(): void
    {
        Schema::table('vendor_bills', fn (Blueprint $table) => $table->dropColumn('is_opening'));
        Schema::table('invoices', fn (Blueprint $table) => $table->dropColumn('is_opening'));
        Schema::table('companies', function (Blueprint $table) {
            $table->dropConstrainedForeignId('opening_entry_id');
            $table->dropColumn(['tax_number', 'logo_path', 'fiscal_year_start_month', 'opening_date']);
        });
    }
};

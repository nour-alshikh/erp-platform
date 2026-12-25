<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** code => [name, type, parent code] */
    private const NEW_ACCOUNTS = [
        '1110' => ['Fixed Assets', 'asset', '1000'],
        '1120' => ['Accumulated Depreciation', 'asset', '1000'],
        '4110' => ['Gain on Asset Sale', 'income', '4000'],
        '5110' => ['Depreciation Expense', 'expense', '5000'],
        '5120' => ['Loss on Asset Disposal', 'expense', '5000'],
    ];

    public function up(): void
    {
        // Checked before any schema change: MySQL cannot roll DDL back.
        $this->assertCodesAreFree();

        Schema::create('fixed_assets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained()->nullOnDelete();
            $table->string('number', 20);
            $table->string('name');
            $table->string('category', 20);
            $table->string('serial_number', 100)->nullable();
            $table->text('notes')->nullable();

            // How it came to the company: paid from cash or bank, bought on credit, or already owned.
            $table->enum('source', ['cash', 'vendor', 'owned']);
            $table->foreignId('vendor_bill_id')->nullable()->constrained()->nullOnDelete();
            $table->date('purchase_date');
            $table->date('recorded_on');
            $table->unsignedBigInteger('cost');
            $table->unsignedBigInteger('tax')->default(0); // VAT, not part of the cost

            $table->unsignedBigInteger('salvage_value')->default(0);
            // Taken before the asset was entered here.
            $table->unsignedBigInteger('opening_depreciation')->default(0);
            // Null for what does not lose value, such as land.
            $table->unsignedSmallInteger('life_months')->nullable();
            $table->date('depreciation_from')->nullable(); // the first day of a month
            $table->unsignedBigInteger('accumulated_depreciation')->default(0);

            $table->enum('status', ['active', 'sold', 'scrapped', 'cancelled'])->default('active');
            $table->date('disposed_on')->nullable();
            $table->unsignedBigInteger('sale_price')->nullable();
            $table->unsignedBigInteger('sale_tax')->nullable();
            // Posted with the disposal so depreciation ends exactly there. Negative when too much was taken before.
            $table->bigInteger('disposal_depreciation')->nullable();
            $table->date('cancelled_on')->nullable();

            foreach (['journal_entry_id', 'disposal_entry_id', 'cancel_journal_entry_id'] as $entry) {
                $table->foreignId($entry)->nullable()->constrained('journal_entries')->nullOnDelete();
            }
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['company_id', 'number']);
            $table->index(['company_id', 'status']);
        });

        Schema::create('depreciation_runs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->date('month'); // its last day, which is also the date of the entry
            $table->unsignedBigInteger('amount');
            $table->enum('status', ['posted', 'cancelled'])->default('posted');
            $table->foreignId('journal_entry_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['company_id', 'month']);
        });

        Schema::create('depreciation_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('depreciation_run_id')->constrained()->cascadeOnDelete();
            $table->foreignId('fixed_asset_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('amount');
            $table->timestamps();
            $table->softDeletes();
        });

        $this->addAccounts();
    }

    /** The added accounts are kept because entries may use them. */
    public function down(): void
    {
        if (DB::table('fixed_assets')->exists()) {
            throw new RuntimeException('There are fixed assets, and their entries would stay without them.');
        }

        Schema::dropIfExists('depreciation_lines');
        Schema::dropIfExists('depreciation_runs');
        Schema::dropIfExists('fixed_assets');
    }

    private function assertCodesAreFree(): void
    {
        foreach (self::NEW_ACCOUNTS as $code => [$name]) {
            $taken = DB::table('accounts')->where('code', (string) $code)->where('name', '!=', $name)->first();

            if ($taken) {
                throw new RuntimeException(
                    "Account code {$code} is needed for \"{$name}\" but is used by \"{$taken->name}\". Change that account's code, then run migrate again."
                );
            }
        }
    }

    private function addAccounts(): void
    {
        foreach (DB::table('accounts')->distinct()->pluck('company_id') as $companyId) {
            foreach (self::NEW_ACCOUNTS as $code => [$name, $type, $parentCode]) {
                DB::table('accounts')->updateOrInsert(['company_id' => $companyId, 'code' => (string) $code], [
                    'name'       => $name,
                    'type'       => $type,
                    'parent_id'  => DB::table('accounts')->where('company_id', $companyId)->where('code', $parentCode)->value('id'),
                    'is_active'  => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }
    }
};

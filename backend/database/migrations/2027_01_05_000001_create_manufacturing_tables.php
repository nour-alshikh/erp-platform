<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const CODE = '5130';

    private const NAME = 'Production Costs Added to Stock';

    public function up(): void
    {
        // Checked before any schema change: MySQL cannot roll DDL back.
        $taken = DB::table('accounts')->where('code', self::CODE)->where('name', '!=', self::NAME)->first();
        if ($taken) {
            throw new RuntimeException('Account code '.self::CODE.' is needed for "'.self::NAME."\" but is used by \"{$taken->name}\". Change that account's code, then run migrate again.");
        }

        // What `qty` units of a product are made of.
        Schema::create('boms', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('qty')->default(1);
            $table->unsignedBigInteger('labour_cost')->default(0); // cents, for the whole quantity
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('bom_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('bom_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('qty');
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('manufacturing_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->string('number', 20);
            $table->foreignId('bom_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('warehouse_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('qty');
            $table->date('date');
            $table->enum('status', ['planned', 'done', 'cancelled'])->default('planned');
            $table->unsignedBigInteger('labour_cost')->default(0); // cents
            $table->text('notes')->nullable();
            // Known when it is done.
            $table->date('done_on')->nullable();
            $table->unsignedInteger('produced_qty')->nullable();
            $table->unsignedBigInteger('material_cost')->nullable(); // cents
            $table->foreignId('journal_entry_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['company_id', 'number']);
            $table->index(['company_id', 'status']);
        });

        Schema::create('manufacturing_order_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('manufacturing_order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('qty');
            $table->unsignedInteger('used_qty')->nullable();
            $table->unsignedBigInteger('cost')->nullable(); // cents, for everything used
            $table->timestamps();
            $table->softDeletes();
        });

        foreach (DB::table('accounts')->distinct()->pluck('company_id') as $companyId) {
            DB::table('accounts')->updateOrInsert(['company_id' => $companyId, 'code' => self::CODE], [
                'name'       => self::NAME,
                'type'       => 'expense',
                'parent_id'  => DB::table('accounts')->where('company_id', $companyId)->where('code', '5000')->value('id'),
                'is_active'  => true,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    /** The added account is kept because entries may use it. */
    public function down(): void
    {
        if (DB::table('manufacturing_orders')->where('status', 'done')->exists()) {
            throw new RuntimeException('Some orders are done, and the stock they made would stay without them.');
        }

        foreach (['manufacturing_order_lines', 'manufacturing_orders', 'bom_lines', 'boms'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};

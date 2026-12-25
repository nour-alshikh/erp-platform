<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A document keeps its amounts in its own currency, next to the exchange rate and its value in the company's
 * currency (the `base_` columns). `currency` is null when it is the company's own currency.
 */
return new class extends Migration
{
    /** code => [name, type, parent code] */
    private const NEW_ACCOUNTS = [
        '4040' => ['Exchange Gains', 'income', '4000'],
        '5040' => ['Exchange Losses', 'expense', '5000'],
    ];

    public function up(): void
    {
        // Checked before any schema change: MySQL cannot roll DDL back.
        $this->assertCodesAreFree();

        // Offers and orders are not in the books, so they need no rate.
        foreach (['quotations', 'sales_orders', 'purchase_orders'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->string('currency', 3)->nullable()->after('status'));
        }
        // The currency is the one of the purchase order.
        Schema::table('goods_received_notes', fn (Blueprint $table) => $table->decimal('exchange_rate', 15, 6)->default(1)->after('status'));

        foreach (['invoices', 'vendor_bills'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $this->currency($table, 'status');
                $table->unsignedBigInteger('base_total')->default(0)->after('credited_amount');
                // Taken off the books so far by payments and returns. What is still open = base_total − base_settled
                $table->unsignedBigInteger('base_settled')->default(0)->after('base_total');
            });
        }

        Schema::table('vouchers', function (Blueprint $table) {
            $this->currency($table, 'amount');
            $table->unsignedBigInteger('base_amount')->default(0)->after('exchange_rate');
            // base_amount less what it settled in the books: a gain on a receipt, a loss on a payment.
            $table->bigInteger('exchange_difference')->default(0)->after('base_amount');
        });

        Schema::table('return_notes', function (Blueprint $table) {
            $this->currency($table, 'applied_amount');
            $table->unsignedBigInteger('base_total')->default(0)->after('exchange_rate');
            $table->unsignedBigInteger('base_applied')->default(0)->after('base_total');
        });

        foreach (['voucher_allocations', 'return_note_allocations'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                // What it took off the document in the books.
                $table->unsignedBigInteger('base_amount')->default(0)->after('amount');
                // Only when an advance or a credit is used later: its own value in the books less base_amount.
                $table->bigInteger('exchange_difference')->default(0)->after('base_amount');
            });
        }

        $this->fillOldRows();
        $this->addAccounts();
    }

    /** The added accounts are kept because entries may use them. */
    public function down(): void
    {
        foreach (['quotations', 'sales_orders', 'purchase_orders', 'invoices', 'vendor_bills', 'vouchers', 'return_notes'] as $name) {
            if (DB::table($name)->whereNotNull('currency')->exists()) {
                throw new RuntimeException("There are {$name} in other currencies, which the old tables cannot hold.");
            }
        }

        foreach (['voucher_allocations', 'return_note_allocations'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn(['base_amount', 'exchange_difference']));
        }
        Schema::table('return_notes', fn (Blueprint $table) => $table->dropColumn(['currency', 'exchange_rate', 'base_total', 'base_applied']));
        Schema::table('vouchers', fn (Blueprint $table) => $table->dropColumn(['currency', 'exchange_rate', 'base_amount', 'exchange_difference']));
        foreach (['invoices', 'vendor_bills'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn(['currency', 'exchange_rate', 'base_total', 'base_settled']));
        }
        Schema::table('goods_received_notes', fn (Blueprint $table) => $table->dropColumn('exchange_rate'));
        foreach (['quotations', 'sales_orders', 'purchase_orders'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn('currency'));
        }
    }

    private function currency(Blueprint $table, string $after): void
    {
        $table->string('currency', 3)->nullable()->after($after);
        $table->decimal('exchange_rate', 15, 6)->default(1)->after('currency');
    }

    /** Everything before today is in the company's currency. */
    private function fillOldRows(): void
    {
        $same = ['updated_at' => DB::raw('updated_at')];

        foreach (['invoices', 'vendor_bills'] as $name) {
            DB::table($name)->update(['base_total' => DB::raw('total'), 'base_settled' => DB::raw('paid_amount + credited_amount')] + $same);
        }
        DB::table('return_notes')->update(['base_total' => DB::raw('total'), 'base_applied' => DB::raw('applied_amount')] + $same);
        foreach (['vouchers', 'voucher_allocations', 'return_note_allocations'] as $name) {
            DB::table($name)->update(['base_amount' => DB::raw('amount')] + $same);
        }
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

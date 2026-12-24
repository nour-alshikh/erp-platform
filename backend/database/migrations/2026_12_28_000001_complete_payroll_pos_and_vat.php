<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const ACCOUNTS = [
        ['code' => '1060', 'name' => 'VAT Receivable',           'type' => 'asset',     'parent' => '1000'],
        ['code' => '2030', 'name' => 'Social Insurance Payable', 'type' => 'liability', 'parent' => '2000'],
        ['code' => '2040', 'name' => 'Payroll Tax Payable',      'type' => 'liability', 'parent' => '2000'],
        ['code' => '2050', 'name' => 'VAT Payable',              'type' => 'liability', 'parent' => '2000'],
    ];

    /** Lines that keep the VAT rate they were made with, so changing a rate never changes old documents. */
    private const TAXED_LINES = [
        'quotation_lines', 'sales_order_lines', 'invoice_lines', 'purchase_order_lines', 'grn_lines', 'pos_transaction_lines',
    ];

    /** The VAT inside documents that had no column for it. */
    private const TAX_TOTALS = ['purchase_orders', 'vendor_bills', 'return_notes', 'return_note_lines', 'pos_returns', 'pos_return_lines'];

    private const PERMISSION = 'override-credit-limit';

    public function up(): void
    {
        // Checked before any schema change: MySQL cannot roll DDL back.
        $this->assertCodesAreFree();

        // This column was never shown or used, so whatever it holds was not chosen by anyone.
        // VAT starts at zero and is turned on from the company settings.
        DB::table('companies')->update(['tax_rate' => 0]);

        Schema::table('companies', function (Blueprint $table) {
            $table->decimal('social_insurance_rate', 5, 2)->default(0)->after('tax_rate');
            $table->decimal('payroll_tax_rate', 5, 2)->default(0)->after('social_insurance_rate');
            $table->boolean('deduct_absences')->default(false)->after('payroll_tax_rate');
            $table->unsignedTinyInteger('working_days_per_month')->default(30)->after('deduct_absences');
        });

        // Null: use the company's rate.
        Schema::table('products', fn (Blueprint $table) => $table->decimal('tax_rate', 5, 2)->nullable()->after('selling_price'));

        foreach (self::TAXED_LINES as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->decimal('tax_rate', 5, 2)->default(0);
                $table->unsignedBigInteger('tax')->default(0); // cents, on top of the line's own amount
            });
        }
        foreach (self::TAX_TOTALS as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->unsignedBigInteger('tax')->default(0)); // cents
        }

        // total = subtotal − discount + tax. A line's discount includes its share of the discount on the whole sale.
        Schema::table('pos_transactions', fn (Blueprint $table) => $table->unsignedBigInteger('discount')->default(0)->after('subtotal'));
        Schema::table('pos_transaction_lines', fn (Blueprint $table) => $table->unsignedBigInteger('discount')->default(0)->after('unit_price'));

        Schema::table('payroll_runs', fn (Blueprint $table) => $table->enum('paid_from', ['cash', 'bank'])->nullable()->after('status'));
        Schema::table('payroll_items', function (Blueprint $table) {
            // base, bonus, overtime, penalty, absence, advance, insurance, tax
            $table->string('category', 20)->default('base')->after('type');
            $table->boolean('is_auto')->default(true)->after('category'); // calculated, not typed by the user
        });

        $this->addAccounts();
        $this->addPermission();
    }

    /** The accounts are kept because entries may use them. */
    public function down(): void
    {
        foreach ([...self::TAXED_LINES, ...self::TAX_TOTALS] as $name) {
            if (DB::table($name)->where('tax', '>', 0)->exists()) {
                throw new RuntimeException("{$name} has VAT, which the old tables cannot hold.");
            }
        }
        if (DB::table('pos_transactions')->where('discount', '>', 0)->exists() || DB::table('payroll_items')->where('category', '!=', 'base')->exists()) {
            throw new RuntimeException('There are POS discounts or payroll additions and deductions, which the old tables cannot hold.');
        }

        DB::table('permissions')->where('name', self::PERMISSION)->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        Schema::table('payroll_items', fn (Blueprint $table) => $table->dropColumn(['category', 'is_auto']));
        Schema::table('payroll_runs', fn (Blueprint $table) => $table->dropColumn('paid_from'));
        Schema::table('pos_transaction_lines', fn (Blueprint $table) => $table->dropColumn('discount'));
        Schema::table('pos_transactions', fn (Blueprint $table) => $table->dropColumn('discount'));
        foreach (self::TAX_TOTALS as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn('tax'));
        }
        foreach (self::TAXED_LINES as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn(['tax_rate', 'tax']));
        }
        Schema::table('products', fn (Blueprint $table) => $table->dropColumn('tax_rate'));
        Schema::table('companies', fn (Blueprint $table) => $table->dropColumn([
            'social_insurance_rate', 'payroll_tax_rate', 'deduct_absences', 'working_days_per_month',
        ]));
    }

    private function assertCodesAreFree(): void
    {
        foreach (self::ACCOUNTS as ['code' => $code, 'name' => $name]) {
            $taken = DB::table('accounts')->where('code', $code)->where('name', '!=', $name)->first();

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
            foreach (self::ACCOUNTS as ['code' => $code, 'name' => $name, 'type' => $type, 'parent' => $parent]) {
                DB::table('accounts')->updateOrInsert(['company_id' => $companyId, 'code' => $code], [
                    'name'       => $name,
                    'type'       => $type,
                    'parent_id'  => DB::table('accounts')->where('company_id', $companyId)->where('code', $parent)->value('id'),
                    'is_active'  => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }
    }

    private function addPermission(): void
    {
        DB::table('permissions')->insertOrIgnore([
            'name' => self::PERMISSION, 'guard_name' => 'sanctum', 'created_at' => now(), 'updated_at' => now(),
        ]);
        $id = DB::table('permissions')->where('name', self::PERMISSION)->where('guard_name', 'sanctum')->value('id');

        foreach (DB::table('roles')->where('guard_name', 'sanctum')->where('name', 'Super Admin')->pluck('id') as $roleId) {
            DB::table('role_has_permissions')->insertOrIgnore(['permission_id' => $id, 'role_id' => $roleId]);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};

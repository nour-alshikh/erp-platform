<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** code => [name, type, parent code] */
    private const NEW_ACCOUNTS = [
        '1015' => ['Bank', 'asset', '1000'],
        '1040' => ['Vendor Advances', 'asset', '1000'],
        '1050' => ['Employee Advances', 'asset', '1000'],
        '2020' => ['Customer Advances', 'liability', '2000'],
    ];

    public function up(): void
    {
        // Checked before any schema change: MySQL cannot roll DDL back.
        $this->assertCodesAreFree();

        Schema::table('accounts', function (Blueprint $table) {
            $table->boolean('is_cash')->default(false)->after('parent_id');
        });
        $this->addAccounts();

        // The document an entry was created from: invoice, grn, voucher, pos_transaction, payroll_run.
        Schema::table('journal_entries', function (Blueprint $table) {
            $table->string('source_type', 30)->nullable()->after('type');
            $table->unsignedBigInteger('source_id')->nullable()->after('source_type');
            $table->index(['source_type', 'source_id']);
        });
        $this->linkOldEntries();

        Schema::create('vouchers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->enum('type', ['receipt', 'payment']);
            $table->string('number', 30);
            $table->date('date');
            $table->unsignedBigInteger('amount'); // cents
            $table->enum('method', ['cash', 'bank', 'cheque', 'card'])->default('cash');
            $table->string('reference', 100)->nullable(); // cheque or transfer number
            $table->text('notes')->nullable();
            $table->string('party_type', 20)->nullable(); // customer, vendor, employee
            $table->unsignedBigInteger('party_id')->nullable();
            // Null only on old payments that never had a journal entry.
            $table->foreignId('cash_account_id')->nullable()->constrained('accounts')->restrictOnDelete();
            $table->foreignId('counter_account_id')->nullable()->constrained('accounts')->restrictOnDelete();
            $table->enum('status', ['posted', 'cancelled'])->default('posted');
            $table->date('cancelled_on')->nullable();
            $table->foreignId('journal_entry_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('cancel_journal_entry_id')->nullable()->constrained('journal_entries')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['company_id', 'number']);
            $table->index(['company_id', 'type', 'date']);
            $table->index(['party_type', 'party_id']);
        });

        Schema::create('voucher_allocations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('voucher_id')->constrained()->cascadeOnDelete();
            $table->foreignId('invoice_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('vendor_bill_id')->nullable()->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('amount'); // cents
            // Set only when an advance is applied after the voucher was posted.
            $table->foreignId('journal_entry_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });
    }

    /** The added accounts are kept because entries may use them. */
    public function down(): void
    {
        Schema::dropIfExists('voucher_allocations');
        Schema::dropIfExists('vouchers');
        Schema::table('journal_entries', function (Blueprint $table) {
            $table->dropIndex(['source_type', 'source_id']);
            $table->dropColumn(['source_type', 'source_id']);
        });
        Schema::table('accounts', fn (Blueprint $table) => $table->dropColumn('is_cash'));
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
        DB::table('accounts')->where('code', '1010')->update(['is_cash' => true]);

        foreach (DB::table('accounts')->distinct()->pluck('company_id') as $companyId) {
            foreach (self::NEW_ACCOUNTS as $code => [$name, $type, $parentCode]) {
                DB::table('accounts')->updateOrInsert(
                    ['company_id' => $companyId, 'code' => (string) $code],
                    [
                        'name'       => $name,
                        'type'       => $type,
                        'parent_id'  => DB::table('accounts')->where('company_id', $companyId)->where('code', $parentCode)->value('id'),
                        'is_cash'    => $code == '1015',
                        'is_active'  => true,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ],
                );
            }
        }
    }

    private function linkOldEntries(): void
    {
        DB::statement("UPDATE journal_entries je JOIN invoices i ON i.company_id = je.company_id AND i.invoice_number = je.reference
            SET je.source_type = 'invoice', je.source_id = i.id WHERE je.type = 'sale'");

        DB::statement("UPDATE journal_entries je JOIN payroll_runs p ON p.company_id = je.company_id
            AND je.reference = CONCAT('PAYROLL-', LPAD(p.year, 4, '0'), '-', LPAD(p.month, 2, '0'))
            SET je.source_type = 'payroll_run', je.source_id = p.id");

        DB::table('journal_entries')->where('type', 'purchase')->where('reference', 'like', 'GRN-%')
            ->update(['source_type' => 'grn', 'source_id' => DB::raw("SUBSTRING_INDEX(reference, '-', -1)")]);

        DB::table('journal_entries')->where('type', 'pos')
            ->update(['source_type' => 'pos_transaction', 'source_id' => DB::raw("SUBSTRING_INDEX(reference, '-', -1)")]);
    }
};

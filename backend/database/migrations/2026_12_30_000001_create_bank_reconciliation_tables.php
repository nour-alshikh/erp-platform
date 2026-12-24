<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The bank details of a cash account. The balance is always the one of the account.
        Schema::create('bank_accounts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('account_id')->unique()->constrained()->restrictOnDelete();
            $table->string('bank_name')->nullable();
            $table->string('account_number', 50)->nullable();
            $table->string('iban', 34)->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('bank_statements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('bank_account_id')->constrained()->restrictOnDelete();
            $table->date('from_date');
            $table->date('to_date');
            $table->bigInteger('opening_balance'); // cents, negative when overdrawn
            $table->bigInteger('closing_balance'); // cents
            $table->enum('status', ['open', 'closed'])->default('open');
            $table->string('file_name')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['bank_account_id', 'to_date']);
        });

        // Lines of the bank and lines of our books that are the same money. Both sides have the same total.
        Schema::create('bank_matches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('bank_statement_id')->constrained()->cascadeOnDelete();
            $table->boolean('is_auto')->default(false);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('bank_statement_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('bank_statement_id')->constrained()->cascadeOnDelete();
            $table->foreignId('bank_match_id')->nullable()->constrained()->nullOnDelete();
            $table->date('date');
            $table->string('description', 500)->nullable();
            $table->string('reference', 100)->nullable();
            $table->bigInteger('amount'); // cents: money in is positive, money out is negative
            // The balance before the first statement, matched with what the books had by then.
            $table->boolean('is_opening')->default(false);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::table('journal_lines', function (Blueprint $table) {
            $table->foreignId('bank_match_id')->nullable()->after('description')->constrained()->nullOnDelete();
        });

        foreach (DB::table('accounts')->where('code', '1015')->where('is_cash', true)->whereNull('deleted_at')->get() as $account) {
            DB::table('bank_accounts')->insert([
                'company_id' => $account->company_id, 'account_id' => $account->id, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::table('journal_lines', fn (Blueprint $table) => $table->dropConstrainedForeignId('bank_match_id'));
        Schema::dropIfExists('bank_statement_lines');
        Schema::dropIfExists('bank_matches');
        Schema::dropIfExists('bank_statements');
        Schema::dropIfExists('bank_accounts');
    }
};

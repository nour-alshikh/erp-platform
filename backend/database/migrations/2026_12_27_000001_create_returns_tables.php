<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const ACCOUNT = ['code' => '4030', 'name' => 'Sales Returns', 'type' => 'income', 'parent' => '4000'];

    public function up(): void
    {
        // Checked before any schema change: MySQL cannot roll DDL back.
        $this->assertCodeIsFree();

        Schema::table('invoices', function (Blueprint $table) {
            $table->enum('status', ['draft', 'unpaid', 'partial', 'paid', 'cancelled'])->default('draft')->change();
            $table->date('cancelled_on')->nullable()->after('status');
            // Settled by returns, not by money. balance due = total − paid_amount − credited_amount
            $table->unsignedBigInteger('credited_amount')->default(0)->after('paid_amount');
            // Where the goods left from. Null on drafts and opening invoices.
            $table->foreignId('warehouse_id')->nullable()->after('customer_id')->constrained()->nullOnDelete();
        });
        Schema::table('vendor_bills', function (Blueprint $table) {
            $table->unsignedBigInteger('credited_amount')->default(0)->after('paid_amount');
        });

        // What the whole line cost under FIFO. A unit cost cannot hold it when it does not divide evenly.
        Schema::table('invoice_lines', fn (Blueprint $table) => $table->unsignedBigInteger('cost_total')->default(0)->after('total'));
        Schema::table('pos_transaction_lines', fn (Blueprint $table) => $table->unsignedBigInteger('cost_total')->default(0)->after('cost_per_unit'));

        Schema::create('return_notes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->enum('type', ['credit', 'debit']); // credit: customer return, debit: return to a vendor
            $table->string('number', 30);
            $table->date('date');
            $table->string('party_type', 20); // customer, vendor
            $table->unsignedBigInteger('party_id');
            $table->foreignId('invoice_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('vendor_bill_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('warehouse_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('total');          // cents
            $table->unsignedBigInteger('applied_amount'); // cents taken off the document itself; the rest is a credit
            $table->text('notes')->nullable();
            $table->foreignId('journal_entry_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['company_id', 'number']);
            $table->index(['party_type', 'party_id']);
        });

        Schema::create('return_note_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('return_note_id')->constrained()->cascadeOnDelete();
            $table->foreignId('invoice_line_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('grn_line_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('qty');
            $table->unsignedBigInteger('total');      // cents credited
            $table->unsignedBigInteger('cost_total'); // cents moved in or out of stock
            $table->timestamps();
            $table->softDeletes();
        });

        // The credit left on a note, used later on another invoice or bill.
        Schema::create('return_note_allocations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('return_note_id')->constrained()->cascadeOnDelete();
            $table->foreignId('invoice_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('vendor_bill_id')->nullable()->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('amount'); // cents
            $table->foreignId('journal_entry_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        // Set on a voucher that pays back the credit left on a note.
        Schema::table('vouchers', function (Blueprint $table) {
            $table->foreignId('return_note_id')->nullable()->after('party_id')->constrained()->nullOnDelete();
        });

        Schema::create('pos_returns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('pos_session_id')->constrained()->cascadeOnDelete(); // open when the goods came back
            $table->foreignId('pos_transaction_id')->constrained()->cascadeOnDelete();
            $table->string('return_number', 30);
            $table->dateTime('date');
            $table->enum('method', ['cash', 'card']);
            $table->unsignedBigInteger('total'); // cents
            $table->text('notes')->nullable();
            $table->foreignId('journal_entry_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['company_id', 'return_number']);
        });

        Schema::create('pos_return_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('pos_return_id')->constrained()->cascadeOnDelete();
            $table->foreignId('pos_transaction_line_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('qty');
            $table->unsignedBigInteger('total');      // cents
            $table->unsignedBigInteger('cost_total'); // cents
            $table->timestamps();
            $table->softDeletes();
        });

        $this->addAccount();
        $this->fillInvoiceCosts();
        $this->fillPosCosts();
    }

    /** The account is kept because entries may use it. */
    public function down(): void
    {
        if (DB::table('invoices')->where('status', 'cancelled')->exists() || DB::table('return_notes')->exists() || DB::table('pos_returns')->exists()) {
            throw new RuntimeException('There are returns or cancelled invoices, which the old tables cannot hold.');
        }

        Schema::dropIfExists('pos_return_lines');
        Schema::dropIfExists('pos_returns');
        Schema::table('vouchers', fn (Blueprint $table) => $table->dropConstrainedForeignId('return_note_id'));
        Schema::dropIfExists('return_note_allocations');
        Schema::dropIfExists('return_note_lines');
        Schema::dropIfExists('return_notes');
        Schema::table('pos_transaction_lines', fn (Blueprint $table) => $table->dropColumn('cost_total'));
        Schema::table('invoice_lines', fn (Blueprint $table) => $table->dropColumn('cost_total'));
        Schema::table('vendor_bills', fn (Blueprint $table) => $table->dropColumn('credited_amount'));
        Schema::table('invoices', function (Blueprint $table) {
            $table->dropConstrainedForeignId('warehouse_id');
            $table->dropColumn(['credited_amount', 'cancelled_on']);
            $table->enum('status', ['draft', 'unpaid', 'partial', 'paid'])->default('draft')->change();
        });
    }

    private function assertCodeIsFree(): void
    {
        ['code' => $code, 'name' => $name] = self::ACCOUNT;
        $taken = DB::table('accounts')->where('code', $code)->where('name', '!=', $name)->first();

        if ($taken) {
            throw new RuntimeException(
                "Account code {$code} is needed for \"{$name}\" but is used by \"{$taken->name}\". Change that account's code, then run migrate again."
            );
        }
    }

    private function addAccount(): void
    {
        ['code' => $code, 'name' => $name, 'type' => $type, 'parent' => $parent] = self::ACCOUNT;

        foreach (DB::table('accounts')->distinct()->pluck('company_id') as $companyId) {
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

    /**
     * Old invoices only kept their cost in the journal. It is shared between the lines by the products' cost
     * prices, so an invoice with one line is exact and the total is always exact.
     */
    private function fillInvoiceCosts(): void
    {
        foreach ($this->postedCosts('invoice') as $invoiceId => $entry) {
            $lines = DB::table('invoice_lines as l')->join('products as p', 'p.id', '=', 'l.product_id')
                ->where('l.invoice_id', $invoiceId)->whereNull('l.deleted_at')->orderBy('l.id')
                ->get(['l.id', 'l.product_id', 'l.qty', 'l.total', DB::raw('l.qty * p.cost_price as weight')]);
            $this->shareCost('invoice_lines', $lines, $entry->cost);

            // The goods left in the same second or so as the entry was posted.
            $first = $lines->first();
            DB::table('invoices')->where('id', $invoiceId)->update([
                'warehouse_id' => $first ? DB::table('stock_movements')
                    ->where('type', 'out')->where('company_id', $entry->company_id)
                    ->where('product_id', $first->product_id)->where('qty', $first->qty)
                    ->whereRaw('ABS(TIMESTAMPDIFF(SECOND, created_at, ?)) <= 5', [$entry->created_at])
                    ->value('warehouse_id') : null,
                'updated_at'   => DB::raw('updated_at'),
            ]);
        }
    }

    private function fillPosCosts(): void
    {
        foreach ($this->postedCosts('pos_transaction') as $transactionId => $entry) {
            $lines = DB::table('pos_transaction_lines')->where('pos_transaction_id', $transactionId)->whereNull('deleted_at')->orderBy('id')
                ->get(['id', 'total', DB::raw('qty * cost_per_unit as weight')]);
            $this->shareCost('pos_transaction_lines', $lines, $entry->cost);
        }
    }

    /** source id => cost of goods sold on its first entry (a void posts a second one) */
    private function postedCosts(string $sourceType)
    {
        return DB::table('journal_entries as e')
            ->join('journal_lines as l', 'l.journal_entry_id', '=', 'e.id')
            ->join('accounts as a', 'a.id', '=', 'l.account_id')
            ->where('e.source_type', $sourceType)->where('e.status', 'posted')->whereNull('e.deleted_at')
            ->where('a.code', '5010')->where('l.debit', '>', 0)
            ->orderByDesc('e.id')
            ->get(['e.source_id', 'e.company_id', 'e.created_at', 'l.debit as cost'])
            ->keyBy('source_id');
    }

    private function shareCost(string $table, $lines, int $cost): void
    {
        $key    = $lines->sum('weight') > 0 ? 'weight' : 'total';
        $weight = (int) $lines->sum($key);
        $seen   = 0;
        $given  = 0;

        foreach ($lines as $i => $line) {
            $seen += (int) $line->{$key};
            // Rounding on the running total makes the shares add up to the cost.
            $upTo  = $i === $lines->count() - 1 ? $cost : intdiv($cost * $seen, max($weight, 1));
            DB::table($table)->where('id', $line->id)->update(['cost_total' => $upTo - $given]);
            $given = $upTo;
        }
    }
};

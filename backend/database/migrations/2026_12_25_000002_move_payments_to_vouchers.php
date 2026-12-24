<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Turns every payments_received / payments_made row into a voucher with one allocation,
 * linked to the journal entry it already had. No new entries, so no balance changes.
 */
return new class extends Migration
{
    private const OLD = [
        // table => [voucher type, number prefix, party type, document table, document key, party key]
        'payments_received' => ['receipt', 'RV', 'customer', 'invoices', 'invoice_id', 'customer_id'],
        'payments_made'     => ['payment', 'PV', 'vendor', 'vendor_bills', 'vendor_bill_id', 'vendor_id'],
    ];

    public function up(): void
    {
        DB::transaction(function () {
            foreach (self::OLD as $table => $map) {
                $this->move($table, $map);
            }
        });

        Schema::drop('payments_received');
        Schema::drop('payments_made');
    }

    /** Restores one payment row per allocation. Vouchers without an invoice or bill have no old equivalent. */
    public function down(): void
    {
        foreach (self::OLD as $table => [$type, , , $documents, $documentKey]) {
            Schema::create($table, function (Blueprint $t) use ($documents, $documentKey) {
                $t->id();
                $t->foreignId('company_id')->constrained()->cascadeOnDelete();
                $t->foreignId($documentKey)->constrained($documents)->cascadeOnDelete();
                $t->unsignedBigInteger('amount');
                $t->date('date');
                $t->enum('method', ['cash', 'bank', 'card'])->default('cash');
                $t->foreignId('journal_entry_id')->nullable()->constrained()->nullOnDelete();
                $t->text('notes')->nullable();
                $t->timestamps();
                $t->softDeletes();
            });

            DB::table($table)->insertUsing(
                ['company_id', $documentKey, 'amount', 'date', 'method', 'journal_entry_id', 'notes', 'created_at', 'updated_at', 'deleted_at'],
                DB::table('voucher_allocations as a')->join('vouchers as v', 'v.id', '=', 'a.voucher_id')
                    ->where('v.type', $type)->where('v.status', 'posted')->whereNotNull("a.$documentKey")
                    ->select([
                        'a.company_id', "a.$documentKey", 'a.amount', 'v.date',
                        DB::raw("IF(v.method = 'cheque', 'bank', v.method)"),
                        'v.journal_entry_id', 'v.notes', 'v.created_at', 'v.updated_at', 'v.deleted_at',
                    ]),
            );
        }

        DB::table('voucher_allocations')->delete();
        DB::table('vouchers')->delete();
    }

    private function move(string $table, array $map): void
    {
        [$type, $prefix, $partyType, $documents, $documentKey, $partyKey] = $map;
        $sequence = [];

        $payments = DB::table("$table as p")
            ->join("$documents as d", 'd.id', '=', "p.$documentKey")
            ->orderBy('p.date')->orderBy('p.id')
            ->get(['p.*', "d.$partyKey as party_id"]);

        if ($payments->count() !== DB::table($table)->count()) {
            throw new RuntimeException("Some rows in {$table} have no matching document; nothing was moved.");
        }

        foreach ($payments as $p) {
            $year = substr($p->date, 0, 4);
            $next = $sequence["$p->company_id-$year"] = ($sequence["$p->company_id-$year"] ?? 0) + 1;

            // Old payments were always posted against 1010, whatever the method.
            $cashAccountId = $p->journal_entry_id
                ? DB::table('accounts')->where('company_id', $p->company_id)->where('code', '1010')->value('id')
                : null;

            $stamps    = ['created_at' => $p->created_at, 'updated_at' => $p->updated_at, 'deleted_at' => $p->deleted_at];
            $voucherId = DB::table('vouchers')->insertGetId([
                'company_id'       => $p->company_id,
                'type'             => $type,
                'number'           => sprintf('%s-%s-%04d', $prefix, $year, $next),
                'date'             => $p->date,
                'amount'           => $p->amount,
                'method'           => $p->method ?: 'bank',
                'notes'            => $p->notes,
                'party_type'       => $partyType,
                'party_id'         => $p->party_id,
                'cash_account_id'  => $cashAccountId,
                'status'           => 'posted',
                'journal_entry_id' => $p->journal_entry_id,
            ] + $stamps);

            DB::table('voucher_allocations')->insert([
                'company_id' => $p->company_id,
                'voucher_id' => $voucherId,
                $documentKey => $p->{$documentKey},
                'amount'     => $p->amount,
            ] + $stamps);

            if ($p->journal_entry_id) {
                DB::table('journal_entries')->where('id', $p->journal_entry_id)
                    ->update(['source_type' => 'voucher', 'source_id' => $voucherId]);
            }
        }
    }
};

<?php

namespace App\Modules\Accounting\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Modules\Accounting\Models\ReturnNote;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Accounting\Repositories\Interfaces\ReturnNoteRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\VoucherRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Credit notes (customer returns) and debit notes (returns to vendors).
 *
 * A note first reduces what is still owed on its own invoice or bill. Anything above that was already
 * paid, so it is held on the advance account until it is used on another document or paid back.
 */
class ReturnNoteService extends BaseService
{
    /** note type => party, and the accounts it settles and holds the credit on */
    private const TYPES = [
        'credit' => ['party' => 'customer', 'settles' => '1020', 'advance' => '2020'],
        'debit'  => ['party' => 'vendor',   'settles' => '2010', 'advance' => '1040'],
    ];

    public function __construct(
        private readonly ReturnNoteRepositoryInterface $notes,
        private readonly VoucherRepositoryInterface $documents,
        private readonly VoucherService $vouchers,
        private readonly AccountingService $accounting,
    ) {}

    public function list(string $type, array $filters = []): LengthAwarePaginator
    {
        return $this->notes->list(['type' => $type] + $filters);
    }

    public function get(string $type, int $id): ReturnNote
    {
        return $this->notes->findOfType($type, $id);
    }

    /** Locks the company, so call it before locking anything else. */
    public function nextNumber(string $type, string $date, int $companyId): string
    {
        return $this->notes->nextNumber($type, $date, $companyId);
    }

    /**
     * Saves and posts a note. The caller has locked $document and moved the stock.
     *
     * @param array $data  type, number, date, warehouse_id, notes
     * The note has the currency and exchange rate of the document, so it takes back exactly what was posted.
     *
     * @param array $lines product_id, qty, total (before VAT), tax, cost_total (company's currency), and invoice_line_id or grn_line_id
     */
    public function create(array $data, Model $document, array $lines, int $companyId): ReturnNote
    {
        ['party' => $partyType, 'settles' => $settles, 'advance' => $advance] = self::TYPES[$data['type']];

        $party   = $this->documents->findParty($partyType, $document->{$partyType.'_id'});
        $net     = array_sum(array_column($lines, 'total'));
        $tax     = array_sum(array_column($lines, 'tax'));
        $total   = $net + $tax;
        $cost    = array_sum(array_column($lines, 'cost_total'));
        $applied = min($total, max($document->balance_due, 0));

        $baseApplied = $document->baseOf($applied);
        $baseCredit  = MoneyHelper::convert($total - $applied, $document->exchange_rate);
        $baseTotal   = $baseApplied + $baseCredit;
        $baseTax     = MoneyHelper::convert($tax, $document->exchange_rate);

        $note = $this->notes->createWithLines($data + [
            'company_id'     => $companyId,
            'party_type'     => $partyType,
            'party_id'       => $party->id,
            $data['type'] === 'credit' ? 'invoice_id' : 'vendor_bill_id' => $document->id,
            'tax'            => $tax,
            'total'          => $total,
            'applied_amount' => $applied,
            'currency'       => $document->currency,
            'exchange_rate'  => $document->exchange_rate,
            'base_total'     => $baseTotal,
            'base_applied'   => $baseApplied,
        ], $lines);

        $entry = $this->post($note, $data['date'], $data['type'] === 'credit'
            ? ['4030' => $baseTotal - $baseTax, '2050' => $baseTax, $settles => -$baseApplied, $advance => -$baseCredit, '1030' => $cost, '5010' => -$cost]
            // Unit costs in stock are rounded to the cent, so a few cents can be left.
            : [$settles => $baseApplied, $advance => $baseCredit, '1030' => -$cost, '1060' => -$baseTax]
                + AccountingService::exchangeLine($cost + $baseTax - $baseTotal),
            ($data['type'] === 'credit' ? 'Credit note' : 'Debit note')." — {$party->name}");
        $this->notes->update($note, ['journal_entry_id' => $entry?->id]);

        $this->documents->changeCreditedAmount($document, $applied, $baseApplied);
        $this->documents->changePartyBalance($party, -$baseTotal);

        return $this->notes->findOfType($note->type, $note->id);
    }

    /** Unpaid documents of the same customer or vendor, in the same currency, that the credit can be used on. */
    public function openDocuments(string $type, int $id): Collection
    {
        $note = $this->notes->findOfType($type, $id);

        return $this->documents->openDocuments($note->party_type, $note->party_id)->where('currency', $note->currency)->values();
    }

    /** Uses the credit left on other invoices or bills. The party's net balance only changes when their exchange rates differ. */
    public function allocate(string $type, int $id, array $data): ReturnNote
    {
        return DB::transaction(function () use ($type, $id, $data) {
            $note = $this->notes->lockOfType($type, $id);
            $this->assertDate($note, $data['date']);

            $documents = $this->vouchers->lockDocuments($note->party_type, $note->party, $data['allocations'], $note->remaining, $note->currency);
            $documents = VoucherService::useAdvance($documents, $note->remaining, $note->remaining_base, $note->exchange_rate);
            $settled   = array_sum(array_column($documents, 'base'));
            $gap       = array_sum(array_column($documents, 'difference'));
            ['settles' => $settles, 'advance' => $advance] = self::TYPES[$type];
            $sign      = $type === 'credit' ? 1 : -1;

            $entry = $this->post($note, $data['date'], [$advance => $sign * ($settled + $gap), $settles => -$sign * $settled]
                + AccountingService::exchangeLine(-$sign * $gap),
                "Credit applied — {$note->number} — {$note->party->name}");

            foreach ($documents as ['document' => $document, 'amount' => $amount, 'base' => $base, 'difference' => $difference]) {
                $this->notes->addAllocation($note, $document, [
                    'amount' => $amount, 'base_amount' => $base, 'exchange_difference' => $difference,
                ], $entry->id);
                $this->documents->changeCreditedAmount($document, $amount, $base);
            }
            $this->documents->changePartyBalance($note->party, $gap);

            return $this->notes->findOfType($type, $id);
        });
    }

    /** Pays the credit back to the customer, or records the vendor paying it back to us. */
    public function refund(string $type, int $id, array $data, int $companyId): Voucher
    {
        return DB::transaction(function () use ($type, $id, $data, $companyId) {
            $note = $this->notes->lockOfType($type, $id);
            $this->assertDate($note, $data['date']);

            if ($data['amount'] > $note->remaining) {
                throw ValidationException::withMessages(['amount' => __('The amount is more than the credit left on this return.')]);
            }

            return $this->vouchers->refund($note, $data, $companyId);
        });
    }

    /**
     * Reverses the entry of a note and of what its credit was used on, so those documents are owed again.
     * The caller moves the stock back.
     */
    public function cancel(string $type, int $id): ReturnNote
    {
        return DB::transaction(function () use ($type, $id) {
            $note = $this->notes->lockOfType($type, $id);
            $this->assertNotCancelled($note);

            if ($note->refunds->isNotEmpty()) {
                throw ValidationException::withMessages(['status' => __('This return was paid back. Cancel its vouchers first.')]);
            }

            $date = max(now()->toDateString(), $note->date->toDateString());
            $undo = fn (int $documentId, int $amount, int $base) => $this->documents->changeCreditedAmount(
                $this->documents->lockDocument($note->party_type, $documentId), -$amount, -$base,
            );

            $undo($note->invoice_id ?? $note->vendor_bill_id, $note->applied_amount, $note->base_applied);
            foreach ($note->allocations as $allocation) {
                $undo($allocation->invoice_id ?? $allocation->vendor_bill_id, $allocation->amount, $allocation->base_amount);
            }
            foreach ($note->allocations->pluck('journal_entry_id')->push($note->journal_entry_id)->filter()->unique() as $entryId) {
                $this->accounting->reverseEntry($entryId, $date);
            }

            $this->documents->changePartyBalance($note->party, $note->base_total - (int) $note->allocations->sum('exchange_difference'));
            $this->notes->update($note, ['cancelled_on' => $date]);

            return $this->notes->findOfType($type, $id);
        });
    }

    private function assertNotCancelled(ReturnNote $note): void
    {
        if ($note->cancelled_on) {
            throw ValidationException::withMessages(['status' => __('This return is already cancelled.')]);
        }
    }

    private function assertDate(ReturnNote $note, string $date): void
    {
        $this->assertNotCancelled($note);

        if ($date < $note->date->toDateString()) {
            throw ValidationException::withMessages(['date' => __('The date cannot be before the return date.')]);
        }
    }

    private function post(ReturnNote $note, string $date, array $amounts, string $description)
    {
        return $this->accounting->postAmounts($amounts, [
            'date'        => $date,
            'reference'   => $note->number,
            'description' => $description,
            'type'        => $note->type === 'credit' ? 'sale' : 'purchase',
            'source_type' => "{$note->type}_note",
            'source_id'   => $note->id,
            // The branch that made the sale, even when the goods came back to another one.
            'warehouse_id' => $note->invoice?->warehouse_id ?? $note->warehouse_id,
        ], $note->company_id);
    }
}

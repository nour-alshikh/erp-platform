<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Accounting\Models\Account;
use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\HR\Models\Employee;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\Invoice;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class VoucherTest extends TestCase
{
    use CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actAs('admin@erp.test');
    }

    // ── Receipts ──────────────────────────────────────────────────────────────

    public function test_one_receipt_pays_several_invoices(): void
    {
        $customer = $this->createCustomer();
        [$first, $second] = [$this->openInvoice($customer, 9000), $this->openInvoice($customer, 5000)];

        $voucher = $this->receive($customer, 11000, [[$first, 9000], [$second, 2000]]);

        $this->assertSame('RV-'.now()->year.'-0001', $voucher['number']);
        $this->assertSame(0, $voucher['unallocated']);
        $this->assertEntry($voucher['journal_entry_id'], ['1010' => 11000, '1020' => -11000]);
        $this->assertDocument($first, 'paid', 9000);
        $this->assertDocument($second, 'partial', 2000);
        $this->assertSame(3000, $customer->fresh()->balance);
    }

    public function test_an_advance_is_held_then_applied_to_an_invoice(): void
    {
        $customer = $this->createCustomer();
        $voucher  = $this->receive($customer, 10000);

        $this->assertEntry($voucher['journal_entry_id'], ['1010' => 10000, '2020' => -10000]);
        $this->assertSame(10000, $voucher['unallocated']);
        $this->assertSame(-10000, $customer->fresh()->balance);

        $invoice = $this->openInvoice($customer, 9000);
        $this->postJson("/api/accounting/vouchers/{$voucher['id']}/allocate", [
            'date'        => now()->toDateString(),
            'allocations' => [['document_id' => $invoice->id, 'amount' => 9000]],
        ])->assertOk()->assertJsonPath('data.unallocated', 1000);

        $this->assertEntry(JournalEntry::latest('id')->first()->id, ['2020' => 9000, '1020' => -9000]);
        $this->assertDocument($invoice, 'paid', 9000);
        $this->assertSame(-1000, $customer->fresh()->balance);

        // Only 1000 of the advance is left.
        $another = $this->openInvoice($customer, 9000);
        $this->postJson("/api/accounting/vouchers/{$voucher['id']}/allocate", [
            'date'        => now()->toDateString(),
            'allocations' => [['document_id' => $another->id, 'amount' => 1001]],
        ])->assertJsonValidationErrors('allocations');

        // Cancelling undoes both entries.
        $this->postJson("/api/accounting/vouchers/{$voucher['id']}/cancel")->assertOk();
        $this->assertDocument($invoice, 'unpaid', 0);
        $this->assertSame(18000, $customer->fresh()->balance);
        $this->assertSame([0, 0, 18000], [$this->balance('1010'), $this->balance('2020'), $this->balance('1020')]);
    }

    public function test_free_receipt_posts_to_the_chosen_account(): void
    {
        $voucher = $this->voucher([
            'type' => 'receipt', 'amount' => 50000, 'counter_account_id' => $this->account('3010'),
        ])->assertCreated()->json('data');

        $this->assertEntry($voucher['journal_entry_id'], ['1010' => 50000, '3010' => -50000]);
    }

    // ── Payments ──────────────────────────────────────────────────────────────

    public function test_payment_to_a_vendor_settles_the_bill_and_keeps_the_rest_as_an_advance(): void
    {
        $vendor = $this->createVendor();
        $bill   = $this->receiveGoods($vendor, now()->toDateString()); // 50000

        $voucher = $this->voucher([
            'type'        => 'payment', 'amount' => 60000, 'method' => 'cheque', 'reference' => 'CHQ-77',
            'party_type'  => 'vendor', 'party_id' => $vendor->id, 'cash_account_id' => $this->account('1015'),
            'allocations' => [['document_id' => $bill->id, 'amount' => 50000]],
        ])->assertCreated()->json('data');

        $this->assertSame('PV-'.now()->year.'-0001', $voucher['number']);
        $this->assertEntry($voucher['journal_entry_id'], ['2010' => 50000, '1040' => 10000, '1015' => -60000]);
        $this->assertDocument($bill, 'paid', 50000);
        $this->assertSame(-10000, $vendor->fresh()->balance);
    }

    public function test_expense_and_employee_advance_vouchers(): void
    {
        $rent = $this->voucher([
            'type' => 'payment', 'amount' => 7000, 'counter_account_id' => $this->account('5030'), 'notes' => 'Shop rent',
        ])->assertCreated()->json('data');
        $advance = $this->voucher([
            'type' => 'payment', 'amount' => 3000, 'party_type' => 'employee', 'party_id' => Employee::firstOrFail()->id,
        ])->assertCreated()->json('data');

        $this->assertEntry($rent['journal_entry_id'], ['5030' => 7000, '1010' => -7000]);
        $this->assertEntry($advance['journal_entry_id'], ['1050' => 3000, '1010' => -3000]);

        $this->postJson("/api/accounting/vouchers/{$advance['id']}/cancel")->assertOk();
        $this->assertSame(0, $this->balance('1050'));
    }

    // ── Pay buttons ───────────────────────────────────────────────────────────

    public function test_pay_buttons_create_vouchers(): void
    {
        $customer = $this->createCustomer();
        $invoice  = $this->openInvoice($customer, 9000);
        $receipt  = $this->postJson('/api/sales/payments', ['invoice_id' => $invoice->id, 'amount' => 4000, 'method' => 'bank'])
            ->assertCreated()->json('data');

        $this->assertSame('receipt', $receipt['type']);
        $this->assertEntry($receipt['journal_entry_id'], ['1015' => 4000, '1020' => -4000]);
        $this->assertDocument($invoice, 'partial', 4000);
        $this->getJson("/api/sales/invoices/{$invoice->id}")->assertJsonPath('data.payments.0.number', $receipt['number']);

        $bill    = $this->receiveGoods($this->createVendor(), now()->toDateString());
        $payment = $this->postJson('/api/purchasing/bill-payments', [
            'vendor_bill_id' => $bill->id, 'amount' => 50000, 'date' => now()->toDateString(), 'method' => 'cash',
        ])->assertCreated()->json('data');

        $this->assertEntry($payment['journal_entry_id'], ['2010' => 50000, '1010' => -50000]);
        $this->getJson("/api/purchasing/bills/{$bill->id}")
            ->assertJsonPath('data.status', 'paid')
            ->assertJsonPath('data.payments.0.number', $payment['number']);
    }

    // ── Cancelling ────────────────────────────────────────────────────────────

    public function test_cancelling_reverses_the_entry_and_reopens_the_invoice(): void
    {
        $customer = $this->createCustomer();
        $invoice  = $this->openInvoice($customer, 9000);
        $kept     = $this->receive($customer, 1000, [[$invoice, 1000]]);
        $voucher  = $this->receive($customer, 8000, [[$invoice, 8000]]);
        $this->assertDocument($invoice, 'paid', 9000);

        $cancelled = $this->postJson("/api/accounting/vouchers/{$voucher['id']}/cancel")
            ->assertOk()->assertJsonPath('data.status', 'cancelled')->json('data');

        $this->assertEntry($cancelled['journal_entry_id'], ['1010' => 8000, '1020' => -8000]);
        $this->assertEntry($cancelled['cancel_journal_entry_id'], ['1010' => -8000, '1020' => 8000]);
        $this->assertDocument($invoice, 'partial', 1000);
        $this->assertSame(8000, $customer->fresh()->balance);
        $this->getJson("/api/sales/invoices/{$invoice->id}")
            ->assertJsonCount(1, 'data.payments')
            ->assertJsonPath('data.payments.0.number', $kept['number']);

        $this->postJson("/api/accounting/vouchers/{$voucher['id']}/cancel")->assertJsonValidationErrors('status');
    }

    // ── Rules ─────────────────────────────────────────────────────────────────

    public function test_invalid_vouchers_are_rejected_and_nothing_is_saved(): void
    {
        $customer = $this->createCustomer();
        $invoice  = $this->openInvoice($customer, 9000);
        $entries  = JournalEntry::count();
        $receipt  = ['type' => 'receipt', 'amount' => 9500, 'party_type' => 'customer', 'party_id' => $customer->id];
        $pay      = fn (int $amount) => ['allocations' => [['document_id' => $invoice->id, 'amount' => $amount]]];

        $cases = [
            [$pay(9001) + $receipt, 'allocations'],                                         // more than the balance due
            [$pay(9000) + ['amount' => 100] + $receipt, 'allocations'],                     // more than the voucher
            [$pay(9000) + ['party_id' => $this->createCustomer()->id] + $receipt, 'allocations'], // someone else's invoice
            [['cash_account_id' => $this->account('5030')] + $receipt, 'cash_account_id'],
            [['type' => 'payment'] + $receipt, 'party_type'],
            [['counter_account_id' => $this->account('3010')] + $receipt, 'counter_account_id'], // party and account together
            [['type' => 'receipt', 'amount' => 100], 'counter_account_id'],
            [['type' => 'receipt', 'amount' => 100, 'counter_account_id' => $this->account('1020')], 'counter_account_id'],
            [['type' => 'receipt', 'amount' => 100, 'counter_account_id' => $this->account('1010')], 'counter_account_id'],
        ];

        foreach ($cases as [$data, $field]) {
            $this->voucher($data)->assertUnprocessable()->assertJsonValidationErrors($field);
        }

        $this->assertSame($entries, JournalEntry::count());
        $this->getJson('/api/accounting/vouchers')->assertJsonCount(0, 'data');
    }

    public function test_numbers_follow_the_type_and_year(): void
    {
        $free = fn (string $type, string $date) => $this->voucher([
            'type' => $type, 'amount' => 100, 'date' => $date, 'counter_account_id' => $this->account('3010'),
        ])->assertCreated()->json('data.number');

        $this->assertSame(
            ['RV-2025-0001', 'RV-2025-0002', 'PV-2025-0001', 'RV-2026-0001'],
            [$free('receipt', '2025-05-01'), $free('receipt', '2025-01-01'), $free('payment', '2025-05-01'), $free('receipt', '2026-01-01')],
        );
        $this->getJson('/api/accounting/vouchers?type=receipt&date_to=2025-12-31')
            ->assertJsonCount(2, 'data')->assertJsonPath('meta.total', 2);
    }

    public function test_permissions(): void
    {
        $invoice = $this->openInvoice($this->createCustomer(), 9000);
        $free    = ['type' => 'receipt', 'amount' => 100, 'counter_account_id' => $this->account('3010')];

        $this->actAs('hr@erp.test');
        $this->getJson('/api/accounting/vouchers')->assertForbidden();
        $this->getJson('/api/accounting/ledger?account_id=1')->assertForbidden();

        $accountant = $this->actAs('accountant@erp.test');
        $this->getJson('/api/accounting/vouchers/parties?type=customer')->assertOk()->assertJsonCount(3, 'data');
        $this->getJson("/api/accounting/vouchers/open-documents?type=customer&party_id={$invoice->customer_id}")
            ->assertOk()->assertJsonPath('data.0.balance_due', 9000);
        $this->voucher($free)->assertCreated();

        // A sales rep can take a payment on an invoice but not write other vouchers.
        $accountant->syncRoles(['Sales Rep']);
        $this->postJson('/api/sales/payments', ['invoice_id' => $invoice->id, 'amount' => 100])->assertCreated();
        $this->voucher($free)->assertForbidden();
    }

    // ── Ledger, statements, entry details ─────────────────────────────────────

    public function test_ledger_and_statements_agree_with_the_other_balances(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class); // one ledger request per account
        $customer = $this->createCustomer();
        $vendor   = $this->createVendor();
        $bill     = $this->receiveGoods($vendor, now()->subDays(40)->toDateString());
        $invoice  = $this->openInvoice($customer, 9000);
        $receipt  = $this->receive($customer, 12000, [[$invoice, 9000]]);
        $this->receive($customer, 500);
        $this->postJson("/api/accounting/vouchers/{$receipt['id']}/cancel")->assertOk();
        $this->voucher([
            'type' => 'payment', 'amount' => 20000, 'party_type' => 'vendor', 'party_id' => $vendor->id,
            'allocations' => [['document_id' => $bill->id, 'amount' => 20000]],
        ])->assertCreated();

        // A draft that was edited before posting: the replaced lines must not be counted.
        $lines = fn (int $amount) => ['date' => now()->toDateString(), 'lines' => [
            ['account_id' => $this->account('1010'), 'debit' => $amount, 'credit' => 0],
            ['account_id' => $this->account('3010'), 'debit' => 0, 'credit' => $amount],
        ]];
        $draft = $this->postJson('/api/accounting/journal-entries', $lines(100))->assertCreated()->json('data.id');
        $this->putJson("/api/accounting/journal-entries/$draft", $lines(250))->assertOk();
        $this->postJson("/api/accounting/journal-entries/$draft/post")->assertOk();

        [$from, $to] = [now()->subDays(30)->toDateString(), now()->toDateString()];
        foreach (['2000-01-01', $from] as $start) {
            $trial = $this->getJson("/api/reports/trial-balance?from=$start&to=$to")->assertOk()->json('data');
            $this->assertSame($trial['total_debit'], $trial['total_credit']);
            $this->assertNotEmpty($trial['rows']);

            foreach ($trial['rows'] as $row) {
                $ledger = $this->getJson("/api/accounting/ledger?account_id={$this->account($row['code'])}&from=$start&to=$to")->assertOk()->json('data');
                $this->assertSame($row['balance'], $ledger['closing_balance'] - $ledger['opening_balance'], $row['code']);
                $this->assertSame($row['total_debit'], $ledger['total_debit']);
            }
        }
        $this->assertSame(-250, $this->balance('3010'));

        $statement = $this->getJson("/api/sales/customers/{$customer->id}/statement?from=$from&to=$to")->assertOk()->json('data');
        $this->assertSame(['invoice', 'voucher', 'voucher', 'voucher_cancelled'], array_column($statement['rows'], 'kind'));
        $this->assertSame(8500, $statement['closing_balance']);
        $this->assertSame($customer->fresh()->balance, $statement['closing_balance']);

        $this->getJson("/api/purchasing/vendors/{$vendor->id}/statement?from=$from&to=$to")
            ->assertOk()
            ->assertJsonPath('data.opening_balance', 50000)
            ->assertJsonPath('data.closing_balance', 30000);
        $this->assertSame(30000, $vendor->fresh()->balance);
    }

    public function test_journal_entry_shows_its_lines_and_source(): void
    {
        $voucher = $this->receive($this->createCustomer(), 10000);

        $this->getJson("/api/accounting/journal-entries/{$voucher['journal_entry_id']}")
            ->assertOk()
            ->assertJsonPath('data.source', ['type' => 'voucher', 'id' => $voucher['id']])
            ->assertJsonPath('data.lines.0.account.code', '1010')
            ->assertJsonPath('data.lines.0.account.name', 'Cash');

        $invoice = $this->openInvoice($this->createCustomer());
        $this->assertSame(2, JournalEntry::where('source_type', 'invoice')->where('source_id', $invoice->id)->count());
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function actAs(string $email): User
    {
        $user = User::where('email', $email)->firstOrFail();
        Sanctum::actingAs($user);

        return $user;
    }

    private function account(string $code): int
    {
        return Account::where('code', $code)->firstOrFail()->id;
    }

    private function voucher(array $data)
    {
        return $this->postJson('/api/accounting/vouchers', $data + [
            'date' => now()->toDateString(), 'method' => 'cash', 'cash_account_id' => $this->account('1010'),
        ]);
    }

    private function receive(Customer $customer, int $amount, array $invoices = []): array
    {
        return $this->voucher([
            'type'        => 'receipt', 'amount' => $amount, 'party_type' => 'customer', 'party_id' => $customer->id,
            'allocations' => array_map(fn ($i) => ['document_id' => $i[0]->id, 'amount' => $i[1]], $invoices),
        ])->assertCreated()->json('data');
    }

    private function openInvoice(Customer $customer, int $total = 9000): Invoice
    {
        $invoice = $this->createInvoice($customer, $total);
        $this->stockIn();
        $this->confirmInvoice($invoice)->assertOk();

        return $invoice->fresh();
    }

    private function assertDocument($document, string $status, int $paid): void
    {
        $document->refresh();
        $this->assertSame([$status, $paid], [$document->status, $document->paid_amount]);
    }

    /** @param array<string, int> $expected account code => debit (+) or credit (−) */
    private function assertEntry(int $entryId, array $expected): void
    {
        $entry  = JournalEntry::with('lines.account')->findOrFail($entryId);
        $actual = $entry->lines->mapWithKeys(fn ($l) => [$l->account->code => $l->debit - $l->credit])->all();

        ksort($expected);
        ksort($actual);
        $this->assertSame('posted', $entry->status);
        $this->assertSame($expected, $actual);
        $this->assertSame(0, array_sum($actual));
    }

    private function balance(string $code): int
    {
        return $this->getJson("/api/accounting/ledger?account_id={$this->account($code)}&from=2000-01-01")->json('data.closing_balance');
    }
}

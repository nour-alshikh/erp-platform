<?php

namespace Tests\Feature;

use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Sales\Models\Invoice;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class OpeningBalanceTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    private const URL = '/api/accounting/opening-balances';

    private string $date;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actAs('admin@erp.test');
        $this->date = now()->subDays(10)->toDateString();
    }

    public function test_everything_is_saved_with_one_balanced_entry(): void
    {
        $this->getJson(self::URL)->assertOk()->assertJsonPath('data.is_saved', false);
        $customer = $this->createCustomer(['payment_terms_days' => 15]);
        $vendor   = $this->createVendor();
        $oldDate  = now()->subDays(60)->toDateString();
        $number   = 'INV-'.now()->year.'-0050';

        $saved = $this->postJson(self::URL, [
            'date'     => $this->date,
            'accounts' => [
                ['account_id' => $this->account('1010'), 'debit' => 100000, 'credit' => 0],
                ['account_id' => $this->account('1015'), 'debit' => 0, 'credit' => 20000], // overdraft
            ],
            'invoices' => [
                ['party_id' => $customer->id, 'number' => $number, 'date' => $oldDate, 'amount' => 30000],
                ['party_id' => $customer->id, 'date' => $oldDate, 'due_date' => $this->date, 'amount' => 5000],
            ],
            'bills'    => [['party_id' => $vendor->id, 'date' => $oldDate, 'amount' => 12000]],
            'stock'    => [
                ['product_id' => $this->product(), 'warehouse_id' => $this->warehouse(), 'qty' => 10, 'unit_cost' => 700],
                ['product_id' => $this->product(), 'warehouse_id' => $this->warehouse(), 'qty' => 5, 'unit_cost' => 800],
            ],
        ])->assertCreated()->assertJsonPath('data.date', $this->date)->json('data');

        $this->assertEntry($saved['journal_entry_id'], [
            '1010' => 100000, '1015' => -20000, '1020' => 35000, '1030' => 11000, '2010' => -12000, '3010' => -114000,
        ]);
        $this->assertSame(1, JournalEntry::count());
        $this->getJson("/api/accounting/journal-entries/{$saved['journal_entry_id']}")
            ->assertJsonPath('data.date', $this->date)->assertJsonPath('data.source.type', 'opening_balance');

        // The documents behind each control account agree with it.
        $this->assertSame(35000, $customer->fresh()->balance);
        $this->assertSame(12000, $vendor->fresh()->balance);
        $this->assertSame([10, 5], StockLayer::orderBy('id')->pluck('qty_remaining')->all());
        $this->assertSame(15, (int) StockMovement::sum('qty'));

        $invoice = Invoice::where('invoice_number', $number)->firstOrFail();
        $this->assertSame(now()->subDays(45)->toDateString(), $invoice->due_date->toDateString());
        $this->assertSame('OB-0001', VendorBill::firstOrFail()->bill_number);
        $this->getJson('/api/reports/ar-aging')->assertJsonPath('data.buckets.31_60', 30000)->assertJsonPath('data.buckets.1_30', 5000);
        $this->getJson('/api/reports/top-customers')->assertJsonMissing(['customer' => $customer->name]);

        // Old invoices are paid like any other, and new numbers continue after them.
        $this->postJson('/api/sales/payments', ['invoice_id' => $invoice->id, 'amount' => 30000])->assertCreated();
        $this->assertSame('paid', $invoice->fresh()->status);
        $this->assertSame('INV-'.now()->year.'-0051', $this->createInvoice($customer)->invoice_number);
        $this->assertSame(5000, $this->balance('1020'));

        // Only once.
        $this->getJson(self::URL)->assertJsonPath('data.is_saved', true);
        $this->postJson(self::URL, ['date' => $this->date, 'accounts' => [
            ['account_id' => $this->account('1010'), 'debit' => 1, 'credit' => 0],
        ]])->assertJsonValidationErrors('date');
    }

    public function test_invalid_balances_are_rejected_and_nothing_is_saved(): void
    {
        $customer = $this->createCustomer();
        $invoice  = ['party_id' => $customer->id, 'number' => 'A-1', 'date' => $this->date, 'amount' => 100];
        $cash     = ['account_id' => $this->account('1010'), 'debit' => 100, 'credit' => 0];

        $cases = [
            [[], 'accounts'],
            [['date' => now()->addDay()->toDateString(), 'accounts' => [$cash]], 'date'],
            [['accounts' => [['account_id' => $this->account('1020')] + $cash]], 'accounts'],
            [['accounts' => [['account_id' => $this->account('3010')] + $cash]], 'accounts'],
            [['accounts' => [$cash, $cash]], 'accounts.0.account_id'],
            [['invoices' => [['date' => now()->toDateString()] + $invoice]], 'invoices.0.date'],
            [['invoices' => [['due_date' => '2000-01-01'] + $invoice]], 'invoices.0.due_date'],
            [['invoices' => [$invoice, ['number' => 'a-1'] + $invoice]], 'invoices.0.number'],
            [['invoices' => [['party_id' => 999999] + $invoice]], 'invoices.0.party_id'],
            [['invoices' => [$invoice], 'accounts' => [['account_id' => $this->account('2020')] + $cash]], 'accounts'], // fails after the invoice was added
            [['stock' => [['product_id' => $this->product(), 'warehouse_id' => $this->warehouse(), 'qty' => 0, 'unit_cost' => 1]]], 'stock.0.qty'],
        ];

        foreach ($cases as [$data, $field]) {
            $this->postJson(self::URL, $data + ['date' => $this->date])->assertUnprocessable()->assertJsonValidationErrors($field);
        }

        $this->assertSame([0, 0, 0], [JournalEntry::count(), Invoice::count(), $customer->fresh()->balance]);
        $this->getJson(self::URL)->assertJsonPath('data.is_saved', false);
    }

    public function test_choices_and_permissions(): void
    {
        $this->actAs('hr@erp.test');
        $this->getJson(self::URL)->assertForbidden();

        // The accountant has no access to the sales or inventory modules, but fills in this form.
        $this->actAs('accountant@erp.test');
        $choices = $this->getJson(self::URL.'/choices')->assertOk()
            ->assertJsonCount(2, 'data.customers')->assertJsonCount(3, 'data.products')->json('data');
        $codes = array_column($choices['accounts'], 'code');
        $this->assertContains('1010', $codes);
        $this->assertEmpty(array_intersect(['1000', '1020', '1030', '2010', '3010'], $codes));
    }

    private function product(): int
    {
        return Product::firstOrFail()->id;
    }

    private function warehouse(): int
    {
        return Warehouse::firstOrFail()->id;
    }
}

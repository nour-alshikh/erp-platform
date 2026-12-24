<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class PaymentTermsTest extends TestCase
{
    use CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        Sanctum::actingAs(User::where('email', 'admin@erp.test')->firstOrFail());
    }

    // ── Vendors ───────────────────────────────────────────────────────────────

    public function test_vendor_bill_is_due_after_the_vendor_terms(): void
    {
        $bill = $this->receiveGoods($this->createVendor(['payment_terms_days' => 45]), '2026-01-10');

        $this->assertSame('2026-02-24', $bill->due_date->toDateString());
        $this->getJson("/api/purchasing/bills/{$bill->id}")->assertOk()->assertJsonPath('data.due_date', '2026-02-24');
        $this->assertJournalsBalanced();
    }

    public function test_due_date_entered_on_the_grn_overrides_the_vendor_terms(): void
    {
        $bill = $this->receiveGoods($this->createVendor(), '2026-01-10', '2026-01-20');

        $this->assertSame('2026-01-20', $bill->due_date->toDateString());
    }

    public function test_grn_due_date_cannot_be_before_the_received_date(): void
    {
        $this->postJson('/api/purchasing/grn', ['date' => '2026-01-10', 'due_date' => '2026-01-09'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('due_date');
    }

    public function test_old_vendor_bill_lands_in_the_right_ap_aging_bucket(): void
    {
        // Received 75 days ago on 30-day terms = 45 days overdue.
        $bill = $this->receiveGoods($this->createVendor(), now()->subDays(75)->toDateString());

        $this->getJson('/api/reports/ap-aging')
            ->assertOk()
            ->assertJsonPath('data.rows.0.bill_number', $bill->bill_number)
            ->assertJsonPath('data.rows.0.days_overdue', 45)
            ->assertJsonPath('data.buckets.31_60', $bill->total)
            ->assertJsonPath('data.buckets.current', 0);
    }

    public function test_ap_aging_uses_the_bill_date_when_there_is_no_due_date(): void
    {
        $bill = $this->receiveGoods($this->createVendor(), now()->subDays(10)->toDateString());
        $bill->update(['due_date' => null]);

        $this->getJson('/api/reports/ap-aging')
            ->assertOk()
            ->assertJsonPath('data.rows.0.days_overdue', 10)
            ->assertJsonPath('data.buckets.1_30', $bill->total);
    }

    // ── Customers ─────────────────────────────────────────────────────────────

    public function test_invoice_is_due_after_the_customer_terms(): void
    {
        $invoice = $this->createInvoice($this->createCustomer(['payment_terms_days' => 15]));

        $this->assertSame(now()->addDays(15)->toDateString(), $invoice->due_date->toDateString());
    }

    public function test_confirming_keeps_the_due_date_unless_another_is_given(): void
    {
        $customer = $this->createCustomer(['payment_terms_days' => 0]);
        $this->stockIn();

        $kept = $this->createInvoice($customer);
        $this->confirmInvoice($kept)->assertOk()->assertJsonPath('data.due_date', now()->toDateString());

        $changed = $this->createInvoice($customer);
        $agreed  = now()->addDays(7)->toDateString();
        $this->confirmInvoice($changed, $agreed)
            ->assertOk()
            ->assertJsonPath('data.due_date', $agreed)
            ->assertJsonPath('data.status', 'unpaid');

        $this->assertJournalsBalanced();
    }

    public function test_confirming_rejects_a_due_date_before_the_invoice_date(): void
    {
        $invoice = $this->createInvoice($this->createCustomer());

        $this->confirmInvoice($invoice, now()->subDay()->toDateString())
            ->assertUnprocessable()
            ->assertJsonValidationErrors('due_date');
        $this->assertSame('draft', $invoice->fresh()->status);
    }

    public function test_terms_default_to_30_days_can_be_edited_and_are_validated(): void
    {
        foreach (['/api/sales/customers', '/api/purchasing/vendors'] as $url) {
            $id = $this->postJson($url, ['name' => 'New'])
                ->assertCreated()
                ->assertJsonPath('data.payment_terms_days', 30)
                ->json('data.id');

            $this->putJson("$url/$id", ['name' => 'New', 'payment_terms_days' => 60])
                ->assertOk()
                ->assertJsonPath('data.payment_terms_days', 60);

            $this->postJson($url, ['name' => 'Bad', 'payment_terms_days' => -1])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('payment_terms_days');
        }
    }
}

<?php

namespace Tests\Feature;

use App\Modules\Accounting\Models\JournalEntry;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Assets\Models\DepreciationRun;
use App\Modules\Assets\Models\FixedAsset;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Settings\Models\Branch;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class FixedAssetTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected bool $seed = true;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-06-15');
        $this->actAs('admin@erp.test');
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function send(array $data = []): TestResponse
    {
        return $this->postJson('/api/assets/fixed-assets', $data + [
            'name' => 'Delivery van', 'category' => 'vehicle', 'source' => 'cash', 'cash_account_id' => $this->account('1015'),
            'purchase_date' => '2026-01-10', 'cost' => 1000000, 'life_months' => 36, 'salvage_value' => 100000,
        ]);
    }

    private function buy(array $data = []): FixedAsset
    {
        return FixedAsset::findOrFail($this->send($data)->assertCreated()->json('data.id'));
    }

    private function depreciate(string $through): TestResponse
    {
        return $this->postJson('/api/assets/depreciation', ['through' => $through]);
    }

    private function dispose(FixedAsset $asset, array $data): TestResponse
    {
        return $this->postJson("/api/assets/fixed-assets/{$asset->id}/dispose", $data);
    }

    /** The screen, the assets and the two accounts must always agree. */
    private function assertAssets(int $cost, int $accumulated): void
    {
        $this->getJson('/api/assets/summary')->assertOk()
            ->assertJsonPath('data.cost', $cost)->assertJsonPath('data.accumulated', $accumulated)->assertJsonPath('data.book_value', $cost - $accumulated);
        $this->assertSame($cost, $this->balance('1110'));
        $this->assertSame(-$accumulated, $this->balance('1120'));
        $this->assertJournalsBalanced();
    }

    // ── Buying ────────────────────────────────────────────────────────────────

    public function test_an_asset_bought_with_money_is_booked_with_its_vat(): void
    {
        $asset = $this->buy(['tax_rate' => 14]);

        $this->assertSame(['FA-0001', 140000, 25000], [$asset->number, $asset->tax, $asset->monthly_depreciation]);
        $this->assertSame('2026-01-01', $asset->depreciation_from->toDateString());
        $this->assertEntry($asset->journal_entry_id, ['1110' => 1000000, '1060' => 140000, '1015' => -1140000]);
        $this->assertAssets(1000000, 0);
        $this->assertSame('FA-0002', $this->buy()->number);

        $vat = $this->getJson('/api/reports/vat-return?from=2026-01-01&to=2026-01-31')->json('data');
        $this->assertContains(['source' => 'fixed_asset', 'net' => 2000000, 'tax' => 140000], $vat['purchases']['rows']);
        $this->assertSame(['vat_payable' => 0, 'vat_receivable' => 0], $vat['other']);
    }

    public function test_an_asset_bought_on_credit_makes_a_bill_that_is_paid_like_any_other(): void
    {
        $vendor = $this->createVendor(['payment_terms_days' => 30]);
        $asset  = $this->buy(['source' => 'vendor', 'vendor_id' => $vendor->id, 'tax_rate' => 10]);
        $bill   = VendorBill::findOrFail($asset->vendor_bill_id);

        $this->assertSame([1100000, 100000, '2026-02-09'], [$bill->total, $bill->tax, $bill->due_date->toDateString()]);
        $this->assertEntry($asset->journal_entry_id, ['1110' => 1000000, '1060' => 100000, '2010' => -1100000]);
        $this->assertSame(1100000, $vendor->fresh()->balance);

        $this->postJson('/api/purchasing/bill-payments', ['vendor_bill_id' => $bill->id, 'amount' => 100000, 'date' => '2026-02-01', 'method' => 'cash'])->assertSuccessful();
        $this->postJson("/api/assets/fixed-assets/{$asset->id}/cancel")->assertJsonValidationErrors('status');
        $this->assertSame(1000000, $vendor->fresh()->balance);

        // Without the payment the mistake can be undone, and the vendor is owed nothing.
        $this->postJson('/api/accounting/vouchers/'.Voucher::latest('id')->value('id').'/cancel')->assertOk();
        $this->postJson("/api/assets/fixed-assets/{$asset->id}/cancel")->assertOk()->assertJsonPath('data.status', 'cancelled');
        $this->assertSame(0, $vendor->fresh()->balance);
        $this->assertSame(0, $this->getJson("/api/purchasing/vendors/{$vendor->id}/statement?from=2026-01-01&to=2026-12-31")->json('data.closing_balance'));
        $this->assertSame(0, $this->balance('2010'));
        $this->assertAssets(0, 0);
    }

    public function test_an_asset_that_was_already_owned(): void
    {
        $owned = ['source' => 'owned', 'purchase_date' => '2024-01-01', 'recorded_on' => '2026-03-01', 'opening_depreciation' => 600000, 'life_months' => 10];
        $asset = $this->buy($owned);

        $this->assertEntry($asset->journal_entry_id, ['1110' => 1000000, '1120' => -600000, '3010' => -400000]);
        $this->assertAssets(1000000, 600000);
        $this->assertSame('2026-03-01', $asset->depreciation_from->toDateString());

        // 300,000 over the ten months that are left.
        $this->depreciate('2026-04')->assertCreated();
        $this->assertAssets(1000000, 660000);

        // Moved from an account where the user kept it until now.
        $old = $this->postJson('/api/accounting/accounts', ['code' => '1500', 'name' => 'Cars', 'type' => 'asset'])->assertCreated()->json('data.id');
        $this->assertEntry($this->buy(['counter_account_id' => $old] + $owned)->journal_entry_id, ['1110' => 1000000, '1120' => -600000, '1500' => -400000]);

        // It is not a purchase of this period.
        $this->assertContains(['source' => 'fixed_asset', 'net' => 0, 'tax' => 0], $this->getJson('/api/reports/vat-return?from=2026-01-01&to=2026-12-31')->json('data.purchases.rows'));
    }

    // ── Depreciation ──────────────────────────────────────────────────────────

    public function test_months_add_up_to_the_whole_value_and_stop_at_the_end(): void
    {
        $this->buy(['cost' => 10000, 'salvage_value' => 0, 'life_months' => 3]);

        $this->getJson('/api/assets/summary')->assertJsonPath('data.due', [
            ['month' => '2026-01-31', 'amount' => 3333], ['month' => '2026-02-28', 'amount' => 3333], ['month' => '2026-03-31', 'amount' => 3334],
        ]);
        $this->depreciate('2026-05')->assertCreated()->assertJsonPath('data.due', [])->assertJsonPath('data.last_month', '2026-03-31');

        $runs = DepreciationRun::orderBy('id')->get();
        $this->assertSame([3333, 3333, 3334], $runs->pluck('amount')->all());
        $this->assertEntry($runs[1]->journal_entry_id, ['5110' => 3333, '1120' => -3333]);
        $this->assertSame('2026-02-28', JournalEntry::find($runs[1]->journal_entry_id)->date->toDateString());
        $this->assertAssets(10000, 10000);

        $this->depreciate('2026-06')->assertJsonValidationErrors('through');
        $this->depreciate('2026-07')->assertJsonValidationErrors('through');
        $this->assertAssets(10000, 10000);
    }

    public function test_an_asset_entered_late_catches_up_and_land_never_depreciates(): void
    {
        $this->buy();
        $this->buy(['category' => 'land', 'name' => 'Plot']);
        $this->depreciate('2026-05')->assertCreated();
        $this->assertAssets(2000000, 125000);

        // From February: four months are taken with the last month recorded, not before it.
        $late = $this->buy(['purchase_date' => '2026-02-20', 'salvage_value' => 0, 'life_months' => 10]);
        $this->getJson('/api/assets/summary')->assertJsonPath('data.due', [['month' => '2026-05-31', 'amount' => 400000]]);
        $this->travelTo('2026-06-30'); // the date of the last entry
        $this->depreciate('2026-06')->assertCreated();
        $this->assertSame(500000, $late->fresh()->accumulated_depreciation);
        $this->assertAssets(3000000, 650000);
        $this->assertCount(2, $this->getJson("/api/assets/fixed-assets/{$late->id}")->json('data.depreciation'));
    }

    public function test_each_branch_carries_the_depreciation_of_its_assets(): void
    {
        $branch = Branch::create(['name' => 'Cairo']);
        $this->buy(['branch_id' => $branch->id]);
        $this->buy(['branch_id' => $branch->id]);
        $this->buy();
        $this->depreciate('2026-01')->assertCreated();

        $lines = JournalEntry::find(DepreciationRun::first()->journal_entry_id)->lines;
        $this->assertSame([50000, 25000], $lines->where('debit', '>', 0)->sortByDesc('debit')->pluck('debit')->values()->all());
        $this->assertSame($branch->id, $lines->firstWhere('debit', 50000)->branch_id);
        $this->assertAssets(3000000, 75000);
    }

    public function test_only_the_last_month_can_be_undone(): void
    {
        $asset = $this->buy();
        $this->depreciate('2026-02')->assertCreated();
        [$first, $last] = DepreciationRun::orderBy('id')->get()->all();

        $this->postJson("/api/assets/depreciation/{$first->id}/cancel")->assertJsonValidationErrors('status');
        $this->postJson("/api/assets/depreciation/{$last->id}/cancel")->assertOk()->assertJsonPath('data.last_month', '2026-01-31');
        $this->postJson("/api/assets/depreciation/{$last->id}/cancel")->assertJsonValidationErrors('status');
        $this->assertAssets(1000000, 25000);
        $this->assertCount(1, $this->getJson("/api/assets/fixed-assets/{$asset->id}")->json('data.depreciation'));

        $this->depreciate('2026-02')->assertCreated();
        $this->assertAssets(1000000, 50000);
    }

    // ── Changing, selling and scrapping ───────────────────────────────────────

    public function test_the_life_is_fixed_once_depreciation_starts(): void
    {
        $asset = $this->buy();
        $url   = "/api/assets/fixed-assets/{$asset->id}";
        $data  = ['name' => 'Van 2', 'category' => 'vehicle', 'life_months' => 10, 'salvage_value' => 0];

        $this->putJson($url, ['salvage_value' => 1000001] + $data)->assertJsonValidationErrors('salvage_value');
        $this->putJson($url, ['depreciation_from' => '2025-12-01'] + $data)->assertJsonValidationErrors('depreciation_from');
        $this->putJson($url, $data)->assertOk()->assertJsonPath('data.monthly_depreciation', 100000)->assertJsonPath('data.depreciation_from', '2026-01-01');

        $this->depreciate('2026-01')->assertCreated();
        $this->putJson($url, ['life_months' => 20] + $data)->assertJsonValidationErrors('life_months');
        $this->putJson($url, ['name' => 'Van 3'] + $data)->assertOk()->assertJsonPath('data.name', 'Van 3');
        $this->postJson("$url/cancel")->assertJsonValidationErrors('status');
    }

    public function test_a_sale_compares_the_price_with_what_is_left_of_the_value(): void
    {
        $asset = $this->buy();
        $this->depreciate('2026-02')->assertCreated();

        // Sold in May: depreciation runs to the end of April, so two months are posted with the sale.
        $sale = ['type' => 'sold', 'date' => '2026-05-20', 'price' => 950000, 'tax_rate' => 14, 'cash_account_id' => $this->account('1010')];
        $this->dispose($asset, $sale)->assertOk()->assertJsonPath('data.disposal_gain', 50000)->assertJsonPath('data.book_value', 0);
        $asset->refresh();
        $this->assertEntry($asset->disposal_entry_id, ['1010' => 1083000, '2050' => -133000, '1110' => -1000000, '1120' => 50000, '5110' => 50000, '4110' => -50000]);
        $this->assertAssets(0, 0);
        $this->assertContains(['source' => 'asset_disposal', 'net' => 950000, 'tax' => 133000], $this->getJson('/api/reports/vat-return?from=2026-05-01&to=2026-05-31')->json('data.sales.rows'));

        $this->dispose($asset, $sale)->assertJsonValidationErrors('status');
        $last = DepreciationRun::latest('id')->value('id');
        $this->postJson("/api/assets/depreciation/$last/cancel")->assertJsonValidationErrors('status');

        $this->postJson("/api/assets/fixed-assets/{$asset->id}/undo-disposal")->assertOk()->assertJsonPath('data.status', 'active');
        $this->assertAssets(1000000, 50000);
        $this->assertSame(0, $this->balance('1010'));
        $this->depreciate('2026-05')->assertCreated();
        $this->assertAssets(1000000, 125000);
    }

    public function test_depreciation_taken_after_the_sale_date_is_given_back(): void
    {
        $asset = $this->buy();
        $this->depreciate('2026-05')->assertCreated();

        // Five months were taken; until the end of February there are two.
        $this->dispose($asset, ['type' => 'scrapped', 'date' => '2026-03-05'])->assertOk()->assertJsonPath('data.disposal_gain', -950000);
        $this->assertEntry($asset->fresh()->disposal_entry_id, ['1110' => -1000000, '1120' => 125000, '5110' => -75000, '5120' => 950000]);
        $this->assertSame(50000, $this->balance('5110'));
        $this->assertAssets(0, 0);
    }

    // ── Rules ─────────────────────────────────────────────────────────────────

    public function test_wrong_data_is_rejected_and_nothing_is_saved(): void
    {
        foreach ([
            [['source' => 'cash', 'cash_account_id' => null], 'cash_account_id'],
            [['cash_account_id' => $this->account('5030')], 'cash_account_id'],
            [['source' => 'vendor'], 'vendor_id'],
            [['source' => 'owned'], 'recorded_on'],
            [['source' => 'owned', 'recorded_on' => '2026-02-01', 'counter_account_id' => $this->account('1020')], 'counter_account_id'],
            [['opening_depreciation' => 5], 'opening_depreciation'],
            [['salvage_value' => 1000001], 'salvage_value'],
            [['purchase_date' => '2026-07-01'], 'purchase_date'],
            [['depreciation_from' => '2025-12-01'], 'depreciation_from'],
            [['category' => 'plane'], 'category'],
        ] as [$data, $error]) {
            $this->send($data)->assertJsonValidationErrors($error);
        }
        $this->assertSame(0, FixedAsset::count());

        // The two accounts are only changed by the assets themselves.
        $this->postJson('/api/accounting/vouchers', [
            'type' => 'payment', 'date' => '2026-06-01', 'amount' => 100, 'method' => 'cash', 'cash_account_id' => $this->account('1010'), 'counter_account_id' => $this->account('1110'),
        ])->assertJsonValidationErrors('counter_account_id');

        $asset = $this->buy();
        $this->dispose($asset, ['type' => 'sold', 'date' => '2026-05-01'])->assertJsonValidationErrors(['price', 'cash_account_id']);
        $this->dispose($asset, ['type' => 'scrapped', 'date' => '2026-01-09'])->assertJsonValidationErrors('date');
    }

    public function test_the_alert_the_export_and_the_permissions(): void
    {
        $this->buy();
        $this->assertCount(5, collect($this->getJson('/api/notifications')->json('data'))->where('type', 'depreciation_due'));
        $this->depreciate('2026-05')->assertCreated();
        $this->assertCount(0, collect($this->getJson('/api/notifications')->json('data'))->where('type', 'depreciation_due'));
        $this->assertStringContainsString('Delivery van', $this->get('/api/exports/fixed-assets?format=csv')->assertOk()->streamedContent());

        $this->withHeader('Accept-Language', 'ar')->getJson('/api/accounting/journal-entries')->assertJsonPath('data.0.description', 'إهلاك 05/2026');

        $user = $this->actAs('accountant@erp.test');
        $user->roles->first()->revokePermissionTo('manage-journals');
        $user->refresh();
        $this->getJson('/api/assets/fixed-assets')->assertOk()->assertJsonPath('data.0.name', 'Delivery van');
        $this->send()->assertForbidden();
        $this->depreciate('2026-06')->assertForbidden();
    }
}

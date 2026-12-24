<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Modules\Inventory\Models\Product;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class PosTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(ThrottleRequests::class);
        $this->actAs('admin@erp.test');
        $this->stock('in', ['qty' => 20, 'cost_per_unit' => 100]);
    }

    public function test_card_money_goes_to_the_bank_and_only_cash_to_the_drawer(): void
    {
        $session = $this->openSession(0);
        $sale    = $this->sell($session, 1, 5000, [['method' => 'card', 'amount' => 3000], ['method' => 'cash', 'amount' => 2500]])
            ->assertCreated()->json('data');

        $this->assertSource('pos_transaction', $sale['id'], [
            ['1010' => 2000, '1015' => 3000, '4020' => -5000],
            ['5010' => 100, '1030' => -100],
        ]);
        $this->assertSame(2000, $this->expectedCash());

        $this->postJson("/api/pos/transactions/{$sale['id']}/void")->assertOk();
        $this->assertSame([0, 0], [$this->balance('1010'), $this->balance('1015')]);
    }

    public function test_discounts_lower_the_price_before_vat(): void
    {
        $this->taxRate(14);
        $session = $this->openSession(0);
        $second  = Product::whereKeyNot($this->product())->firstOrFail()->id;
        $this->stock('in', ['product_id' => $second, 'qty' => 5, 'cost_per_unit' => 100]);

        // 2 × 1000 − 100 = 1900 and 1 × 1000; the 100 on the sale is shared 65 + 35.
        $sale = $this->postJson('/api/pos/transactions', [
            'pos_session_id' => $session,
            'discount'       => 100,
            'lines'          => [
                ['product_id' => $this->product(), 'qty' => 2, 'unit_price' => 1000, 'discount' => 100],
                ['product_id' => $second, 'qty' => 1, 'unit_price' => 1000],
            ],
            'payments'       => [['method' => 'cash', 'amount' => 3192]],
        ])->assertCreated()->json('data');

        $this->assertSame([3000, 200, 392, 3192], [$sale['subtotal'], $sale['discount'], $sale['tax'], $sale['total']]);
        $this->assertSame([165, 35], array_column($sale['lines'], 'discount'));
        $this->assertSame([1835, 965], array_column($sale['lines'], 'total'));
        $this->assertSame([257, 135], array_column($sale['lines'], 'tax'));
        $this->assertSource('pos_transaction', $sale['id'], [
            ['1010' => 3192, '4020' => -2800, '2050' => -392],
            ['5010' => 300, '1030' => -300],
        ]);

        // Returning one at a time gives back exactly what was paid, VAT included.
        $back = fn (string $method) => $this->postJson('/api/pos/returns', [
            'pos_transaction_id' => $sale['id'], 'method' => $method,
            'lines' => [['pos_transaction_line_id' => $sale['lines'][0]['id'], 'qty' => 1]],
        ]);
        $first  = $back('cash')->assertCreated()->json('data');
        $second = $back('cash')->assertCreated()->json('data');
        $this->assertSame(1835 + 257, $first['total'] + $second['total']);
        $this->assertSame(257, $first['tax'] + $second['tax']);
        $this->assertSame(-135, $this->balance('2050'));
    }

    public function test_a_discount_cannot_be_more_than_the_price(): void
    {
        $session = $this->openSession(0);
        $sale    = fn (array $data, array $line = []) => $this->postJson('/api/pos/transactions', $data + [
            'pos_session_id' => $session,
            'lines'          => [$line + ['product_id' => $this->product(), 'qty' => 1, 'unit_price' => 1000]],
            'payments'       => [['method' => 'cash', 'amount' => 1000]],
        ]);

        $sale([], ['discount' => 1001])->assertJsonValidationErrors('lines');
        $sale(['discount' => 501], ['discount' => 500])->assertJsonValidationErrors('discount');
        $sale(['discount' => -1])->assertJsonValidationErrors('discount');
        $this->assertSame(20, $this->onHand());
    }

    public function test_z_report(): void
    {
        $this->taxRate(10);
        $session = $this->openSession(10000);
        $sale    = $this->sell($session, 2, 1000, [['method' => 'cash', 'amount' => 5000]])->assertCreated()->json('data'); // 2200
        $this->sell($session, 1, 3000, [['method' => 'card', 'amount' => 3300]])->assertCreated();
        $void = $this->sell($session, 1, 500, [['method' => 'cash', 'amount' => 550]])->assertCreated()->json('data.id');
        $this->postJson("/api/pos/transactions/$void/void")->assertOk();
        $this->postJson('/api/pos/returns', [
            'pos_transaction_id' => $sale['id'], 'method' => 'cash',
            'lines' => [['pos_transaction_line_id' => $sale['lines'][0]['id'], 'qty' => 1]],
        ])->assertCreated();
        $this->postJson("/api/pos/sessions/$session/close", ['actual_cash' => 11000])->assertOk();

        $report = $this->getJson("/api/pos/sessions/$session/report")->assertOk()->json('data');
        $this->assertEquals(['count' => 2, 'subtotal' => 5000, 'discount' => 0, 'tax' => 500, 'total' => 5500], $report['sales']);
        $this->assertSame(['cash' => 2200, 'card' => 3300], $report['payments']);
        $this->assertSame(['count' => 1, 'total' => 550], $report['voids']);
        $this->assertSame(['count' => 1, 'tax' => 100, 'total' => 1100, 'cash' => 1100, 'card' => 0], $report['returns']);
        $this->assertSame([10000, 11100, 11000, -100], array_map(
            fn (string $key) => $report['session'][$key], ['opening_float', 'expected_cash', 'actual_cash', 'variance'],
        ));
        $this->assertNotNull($report['session']['closed_by']['name']);

        // Someone else needs to manage sessions, or at least to be allowed in the POS.
        $this->actAs('hr@erp.test');
        $this->getJson("/api/pos/sessions/$session/report")->assertForbidden();
    }

    private function taxRate(float $rate): void
    {
        Company::query()->update(['tax_rate' => $rate]);
        $this->actAs('admin@erp.test');
    }
}

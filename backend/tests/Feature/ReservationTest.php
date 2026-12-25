<?php

namespace Tests\Feature;

use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Purchasing\Models\GrnLine;
use App\Modules\Purchasing\Models\VendorBill;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

/** Planned manufacturing orders keep their materials: 10 are in stock, and each table takes 2. */
class ReservationTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected bool $seed = true;

    private int $table;

    private int $warehouse;

    private VendorBill $bill;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-06-15');
        $this->actAs('admin@erp.test');
        $this->warehouse = Warehouse::firstOrFail()->id;
        $this->bill      = $this->receiveGoods($this->createVendor(), '2026-06-15');
        if ($extra = $this->onHand() - 10) {
            $this->stock('out', ['qty' => $extra, 'date' => '2026-06-15']);
        }

        $this->table = $this->postJson('/api/inventory/products', [
            'name' => 'Table', 'sku' => 'Table', 'selling_price' => 90000, 'cost_price' => 700, 'unit_of_measure' => 'pcs', 'reorder_point' => 0,
        ])->assertCreated()->json('data.id');
        $this->postJson('/api/manufacturing/boms', ['product_id' => $this->table, 'qty' => 1, 'lines' => [['product_id' => $this->product(), 'qty' => 2]]])->assertCreated();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function order(int $qty, array $data = []): int
    {
        return $this->postJson('/api/manufacturing/orders', $data + $this->details($qty) + ['product_id' => $this->table])->assertCreated()->json('data.id');
    }

    private function details(int $qty): array
    {
        return ['warehouse_id' => $this->warehouse, 'qty' => $qty, 'date' => '2026-06-15'];
    }

    private function finish(int $id, int $made, ?int $used = null): TestResponse
    {
        $line = $this->getJson("/api/manufacturing/orders/$id")->json('data.lines.0.id');

        return $this->postJson("/api/manufacturing/orders/$id/finish", [
            'date' => '2026-06-15', 'produced_qty' => $made, 'lines' => $used === null ? [] : [['id' => $line, 'used_qty' => $used]],
        ]);
    }

    /** What the order may use of its material. */
    private function available(int $order): int
    {
        return $this->getJson("/api/manufacturing/orders/$order")->json('data.lines.0.available');
    }

    /** @return array{int, int, int} in stock, reserved and free */
    private function level(): array
    {
        $level = collect($this->getJson('/api/inventory/stock/levels')->assertOk()->json('data'))
            ->first(fn ($l) => $l['product']['id'] === $this->product() && $l['warehouse']['id'] === $this->warehouse);

        return [$level['qty'], $level['reserved'], $level['free']];
    }

    private function transfer(int $qty, int $status): ?array
    {
        $to = Warehouse::firstOrCreate(['name' => 'Second']);

        return $this->stock('transfer', ['from_warehouse_id' => $this->warehouse, 'to_warehouse_id' => $to->id, 'qty' => $qty, 'date' => '2026-06-15'], $status);
    }

    // ── Tests ─────────────────────────────────────────────────────────────────

    public function test_reserved_materials_cannot_be_sold_moved_or_returned(): void
    {
        $this->order(5);
        $this->assertSame([10, 10, 0], $this->level());

        $name    = $this->getJson('/api/inventory/products/'.$this->product())->json('data.name');
        $message = "Only 0 of $name are free in this warehouse. Manufacturing orders reserved 10.";
        $invoice = $this->createInvoice($this->createCustomer());
        $session = $this->openSession(0);
        $return  = ['grn_id' => $this->bill->grn_id, 'date' => '2026-06-15', 'lines' => [['grn_line_id' => GrnLine::where('grn_id', $this->bill->grn_id)->value('id'), 'qty' => 1]]];

        $this->confirmInvoice($invoice)->assertJsonValidationErrors(['warehouse_id' => $message]);
        $this->sell($session, 1, 9000, [['method' => 'cash', 'amount' => 20000]])->assertJsonValidationErrors(['lines' => $message]);
        $this->postJson('/api/purchasing/returns', $return)->assertJsonValidationErrors(['lines' => $message]);
        $this->transfer(1, 422);
        $this->assertSame([10, 10, 0], $this->level());

        // More than there is gets the usual message.
        $this->sell($session, 11, 9000, [['method' => 'cash', 'amount' => 200000]])->assertJsonValidationErrors(['lines' => 'Not enough stock']);

        // Broken goods are gone, reserved or not.
        $this->stock('out', ['qty' => 1, 'date' => '2026-06-15']);
        $this->assertSame([9, 9, 0], $this->level());
    }

    public function test_the_rest_is_free_and_other_warehouses_are_not_touched(): void
    {
        $this->order(3);
        $this->assertSame([10, 6, 4], $this->level());
        $this->getJson('/api/manufacturing/boms')->assertJsonPath('data.0.can_make', 2);

        $this->transfer(5, 422);
        $this->transfer(3, 201);
        $this->confirmInvoice($this->createInvoice($this->createCustomer()))->assertOk();
        $this->assertSame([6, 6, 0], $this->level());

        // The 3 in the second warehouse can be sold.
        $second = Warehouse::where('name', 'Second')->firstOrFail()->id;
        $this->getJson('/api/manufacturing/boms')->assertJsonPath('data.0.can_make', 1);
        $this->postJson("/api/sales/invoices/{$this->createInvoice($this->createCustomer())->id}/confirm", ['warehouse_id' => $second])->assertOk();
    }

    public function test_materials_are_released_by_cancelling_finishing_or_turning_it_off(): void
    {
        $order = $this->order(2);
        $this->assertSame([10, 4, 6], $this->level());

        $this->putJson("/api/manufacturing/orders/$order", $this->details(3))->assertOk()->assertJsonPath('data.reserve_materials', true);
        $this->assertSame([10, 6, 4], $this->level());
        $this->putJson("/api/manufacturing/orders/$order", $this->details(3) + ['reserve_materials' => false])->assertOk()->assertJsonPath('data.reserve_materials', false);
        $this->assertSame([10, 0, 10], $this->level());
        $this->putJson("/api/manufacturing/orders/$order", $this->details(3) + ['reserve_materials' => true])->assertOk();

        $this->finish($order, 3)->assertOk();
        $this->assertSame([4, 0, 4], $this->level());
        $this->postJson("/api/manufacturing/orders/$order/undo")->assertOk();
        $this->assertSame([10, 6, 4], $this->level());
        $this->postJson("/api/manufacturing/orders/$order/cancel")->assertOk();
        $this->assertSame([10, 0, 10], $this->level());
    }

    public function test_the_first_order_is_served_first(): void
    {
        $first  = $this->order(4);
        $second = $this->order(3);
        $loose  = $this->order(1, ['reserve_materials' => false]);

        $this->assertSame([10, 2, 0], array_map($this->available(...), [$first, $second, $loose]));
        $this->getJson("/api/manufacturing/orders/$second")->assertJsonPath('data.lines.0.on_hand', 10);
        $this->finish($second, 3)->assertJsonValidationErrors(['lines' => 'Only 2 of']);
        $this->finish($loose, 1)->assertJsonValidationErrors(['lines' => 'Only 0 of']);

        // It may use more than it planned.
        $this->finish($first, 4, 9)->assertOk();
        $this->assertSame([1, 1, 0], $this->level());
        $this->assertSame([1, 0], array_map($this->available(...), [$second, $loose]));
    }
}

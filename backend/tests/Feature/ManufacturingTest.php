<?php

namespace Tests\Feature;

use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Settings\Models\ActivityLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class ManufacturingTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected bool $seed = true;

    private int $table;

    private int $wood;

    private int $screw;

    private int $warehouse;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-06-15');
        $this->actAs('admin@erp.test');
        $this->warehouse = Warehouse::firstOrFail()->id;
        [$this->table, $this->wood, $this->screw] = array_map($this->newProduct(...), ['Table', 'Wood', 'Screw']);
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function newProduct(string $name): int
    {
        return $this->postJson('/api/inventory/products', [
            'name' => $name, 'sku' => $name, 'selling_price' => 90000, 'cost_price' => 700, 'unit_of_measure' => 'pcs', 'reorder_point' => 0,
        ])->assertCreated()->json('data.id');
    }

    /** 2 tables are made of 5 wood and 8 screws, with 30.01 of work. */
    private function bom(array $data = []): TestResponse
    {
        return $this->postJson('/api/manufacturing/boms', $data + [
            'product_id' => $this->table, 'qty' => 2, 'labour_cost' => 3001,
            'lines' => [['product_id' => $this->wood, 'qty' => 5], ['product_id' => $this->screw, 'qty' => 8]],
        ]);
    }

    private function order(int $qty = 4): array
    {
        return $this->postJson('/api/manufacturing/orders', ['product_id' => $this->table, 'warehouse_id' => $this->warehouse, 'qty' => $qty, 'date' => '2026-06-14'])
            ->assertCreated()->json('data');
    }

    private function finish(int $id, int $made, array $data = []): TestResponse
    {
        return $this->postJson("/api/manufacturing/orders/$id/finish", $data + ['date' => '2026-06-15', 'produced_qty' => $made]);
    }

    private function buy(int $product, int $qty, int $cost, string $date = '2026-06-01'): void
    {
        $this->stock('in', ['product_id' => $product, 'qty' => $qty, 'cost_per_unit' => $cost, 'date' => $date]);
    }

    private function inStock(int $product): int
    {
        return (int) StockLayer::where('product_id', $product)->sum('qty_remaining');
    }

    /** What is in stock must be worth what account 1030 says. */
    private function assertStockMatchesBooks(): void
    {
        $value = (int) StockLayer::sum(DB::raw('qty_remaining * cost_per_unit'));
        $this->assertSame($value, $this->net('1030'));
        $this->assertJournalsBalanced();
    }

    private function net(string $code): int
    {
        return (int) DB::table('journal_lines')->where('account_id', $this->account($code))->selectRaw('SUM(debit) - SUM(credit) as net')->value('net');
    }

    // ── Bills of materials ────────────────────────────────────────────────────

    public function test_a_bill_of_materials_estimates_the_cost(): void
    {
        $this->buy($this->wood, 10, 1000);
        $this->buy($this->wood, 10, 2000);

        // Wood costs 1500 on average. There are no screws, so their cost price is used.
        $id = $this->bom()->assertCreated()
            ->assertJsonPath('data.material_cost', 5 * 1500 + 8 * 700)
            ->assertJsonPath('data.unit_cost', (int) round((7500 + 5600 + 3001) / 2))
            ->assertJsonPath('data.can_make', 0)->json('data.id');
        $this->buy($this->screw, 17, 100);
        $this->getJson("/api/manufacturing/boms/$id")->assertJsonPath('data.can_make', 4); // 17 screws are enough for 4, 20 wood for 8

        $this->bom()->assertJsonValidationErrors('product_id');
        $this->putJson("/api/manufacturing/boms/$id", ['qty' => 1, 'lines' => [['product_id' => $this->table, 'qty' => 1]]])->assertJsonValidationErrors('lines');
        $this->bom(['product_id' => $this->wood])->assertJsonValidationErrors('lines');
        $this->bom(['lines' => []])->assertJsonValidationErrors('lines');

        $this->putJson("/api/manufacturing/boms/$id", ['qty' => 1, 'lines' => [['product_id' => $this->wood, 'qty' => 3]]])->assertOk()
            ->assertJsonCount(1, 'data.lines')->assertJsonPath('data.labour_cost', 0);
        $this->assertSame(['Wood × 3'], ActivityLog::where('subject_type', 'bom')->where('event', 'updated')->latest('id')->firstOrFail()->new['lines']);
        $this->getJson('/api/manufacturing/boms?search=wood')->assertJsonCount(1, 'data');

        $this->deleteJson("/api/manufacturing/boms/$id")->assertNoContent();
        $this->bom()->assertCreated();
    }

    // ── Orders ────────────────────────────────────────────────────────────────

    public function test_an_order_turns_materials_into_a_product_at_their_real_cost(): void
    {
        $this->bom();
        $this->buy($this->wood, 6, 1000);
        $this->buy($this->wood, 10, 1300, '2026-06-02');
        $this->buy($this->screw, 40, 33);

        // 3 tables need 7.5 wood, which is 8, and 12 screws.
        $order = $this->order(3);
        $this->assertSame('MO-2026-0001', $order['number']);
        $this->assertSame([[8, 16], [12, 40]], array_map(fn ($l) => [$l['qty'], $l['available']], $order['lines']));
        $this->assertSame(4502, $order['labour_cost']);
        $before = $this->net('1030');

        // Oldest wood first: 6 × 1000 + 2 × 1300. One screw more than planned.
        $materials = 8600 + 13 * 33;
        $this->finish($order['id'], 3, ['lines' => [['id' => $order['lines'][1]['id'], 'used_qty' => 13]]])->assertOk()
            ->assertJsonPath('data.status', 'done')->assertJsonPath('data.material_cost', $materials)
            ->assertJsonPath('data.total_cost', $materials + 4502)->assertJsonPath('data.lines.1.used_qty', 13);

        $this->assertSame([3, 8, 27], array_map($this->inStock(...), [$this->table, $this->wood, $this->screw]));
        $this->assertSame($materials + 4502, (int) StockLayer::where('product_id', $this->table)->sum(DB::raw('qty_remaining * cost_per_unit')));
        $this->assertSame($before + 4502, $this->net('1030'));
        $this->assertSame(-4502, $this->net('5130'));
        $this->assertStockMatchesBooks();

        $this->finish($order['id'], 3)->assertJsonValidationErrors('status');
        $this->postJson("/api/manufacturing/orders/{$order['id']}/cancel")->assertJsonValidationErrors('status');
    }

    public function test_an_order_without_work_posts_nothing_and_waste_makes_the_rest_dearer(): void
    {
        $this->bom(['labour_cost' => 0]);
        $this->buy($this->wood, 10, 1000);
        $this->buy($this->screw, 16, 50);
        $entries = DB::table('journal_entries')->count();

        $this->finish($this->order(4)['id'], 3)->assertOk()->assertJsonPath('data.journal_entry_id', null)->assertJsonPath('data.unit_cost', 3600);
        $this->assertSame($entries, DB::table('journal_entries')->count());
        $this->assertStockMatchesBooks();
    }

    public function test_missing_materials_stop_the_order_and_nothing_moves(): void
    {
        $this->bom();
        $this->buy($this->wood, 10, 1000);
        $this->buy($this->screw, 15, 50);
        $id = $this->order(4)['id'];

        $this->assertStringContainsString('Screw', $this->finish($id, 4)->assertJsonValidationErrors('lines')->json('errors.lines.0'));
        $this->assertSame([0, 10, 15], array_map($this->inStock(...), [$this->table, $this->wood, $this->screw]));
        $this->finish($id, 4, ['date' => '2026-06-16'])->assertJsonValidationErrors('date');
        $this->finish($id, 0)->assertJsonValidationErrors('produced_qty');

        // Stock of another warehouse does not count.
        $other = $this->postJson('/api/inventory/warehouses', ['name' => 'Other'])->json('data.id');
        $this->putJson("/api/manufacturing/orders/$id", ['warehouse_id' => $other, 'qty' => 2, 'date' => '2026-06-14'])->assertOk()
            ->assertJsonPath('data.lines.0.available', 0)->assertJsonPath('data.lines.0.qty', 5)->assertJsonPath('data.labour_cost', 3001);
        $this->finish($id, 2)->assertJsonValidationErrors('lines');

        $this->postJson("/api/manufacturing/orders/$id/cancel")->assertOk()->assertJsonPath('data.status', 'cancelled');
        $this->finish($id, 2)->assertJsonValidationErrors('status');
        $this->getJson('/api/manufacturing/orders?status=planned')->assertJsonCount(0, 'data');
    }

    public function test_a_finished_order_is_undone_while_the_product_is_there(): void
    {
        $this->bom();
        $this->buy($this->wood, 10, 1001);
        $this->buy($this->screw, 16, 33);
        $id    = $this->order(3)['id'];
        $books = [$this->net('1030'), $this->net('5130')];

        $this->finish($id, 3)->assertOk();
        $this->postJson("/api/manufacturing/orders/$id/undo")->assertOk()
            ->assertJsonPath('data.status', 'planned')->assertJsonPath('data.material_cost', null)->assertJsonPath('data.lines.0.used_qty', null);
        $this->assertSame([0, 10, 16], array_map($this->inStock(...), [$this->table, $this->wood, $this->screw]));
        $this->assertSame($books, [$this->net('1030'), $this->net('5130')]);
        $this->assertStockMatchesBooks();
        $this->postJson("/api/manufacturing/orders/$id/undo")->assertJsonValidationErrors('status');

        // Not after one was sold or taken.
        $this->finish($id, 3)->assertOk();
        $this->stock('out', ['product_id' => $this->table, 'qty' => 1]);
        $this->postJson("/api/manufacturing/orders/$id/undo")->assertJsonValidationErrors('status');
        $this->assertSame(2, $this->inStock($this->table));
        $this->assertStockMatchesBooks();
    }

    public function test_an_order_needs_a_recipe_and_keeps_its_materials_when_the_recipe_changes(): void
    {
        $this->postJson('/api/manufacturing/orders', ['product_id' => $this->table, 'warehouse_id' => $this->warehouse, 'qty' => 1, 'date' => '2026-06-14'])
            ->assertJsonValidationErrors('product_id');

        $bom   = $this->bom()->json('data.id');
        $order = $this->order(2)['id'];
        $this->putJson("/api/manufacturing/boms/$bom", ['qty' => 1, 'lines' => [['product_id' => $this->wood, 'qty' => 1]]])->assertOk();
        $this->getJson("/api/manufacturing/orders/$order")->assertJsonCount(2, 'data.lines')->assertJsonPath('data.lines.0.qty', 5);

        $data = ['warehouse_id' => $this->warehouse, 'date' => '2026-06-14', 'notes' => 'Urgent'];
        $this->putJson("/api/manufacturing/orders/$order", $data + ['qty' => 2])->assertJsonCount(2, 'data.lines');
        $this->putJson("/api/manufacturing/orders/$order", $data + ['qty' => 3])->assertJsonCount(1, 'data.lines')->assertJsonPath('data.lines.0.qty', 3);
        $this->deleteJson("/api/manufacturing/boms/$bom")->assertNoContent();
        $this->getJson("/api/manufacturing/orders/$order")->assertOk()->assertJsonPath('data.product.name', 'Table');
    }

    public function test_who_may_manufacture(): void
    {
        $bom   = $this->bom()->json('data.id');
        $order = $this->order()['id'];

        $user = $this->actAs('hr@erp.test');
        $this->getJson('/api/manufacturing/boms')->assertForbidden();
        $this->getJson("/api/manufacturing/orders/$order")->assertForbidden();

        // Purchasing plans; only who manages the stock can move it.
        $user->syncRoles(['Purchasing']);
        $this->actAs('hr@erp.test');
        $this->getJson("/api/manufacturing/boms/$bom")->assertOk();
        $this->order();
        $this->finish($order, 4)->assertForbidden();
        $this->postJson("/api/manufacturing/orders/$order/undo")->assertForbidden();

        $user->syncRoles(['Warehouse']);
        $this->actAs('hr@erp.test');
        $this->finish($order, 4)->assertJsonValidationErrors('lines');
    }
}

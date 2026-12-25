<?php

namespace App\Modules\Manufacturing\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Making one product. Nothing moves while it is planned, but its materials can be reserved. When it is done, the materials leave the warehouse
 * and the product enters it for what they and the work cost.
 */
class ManufacturingOrder extends BaseModel
{
    use LogsActivity;

    protected $fillable = [
        'company_id', 'number', 'bom_id', 'product_id', 'warehouse_id', 'qty', 'date', 'status', 'reserve_materials', 'labour_cost', 'notes',
        'done_on', 'produced_qty', 'material_cost', 'journal_entry_id',
    ];

    protected $attributes = ['status' => 'planned', 'reserve_materials' => true];

    protected function casts(): array
    {
        return [
            'date'              => 'date',
            'done_on'           => 'date',
            'qty'               => 'integer',
            'labour_cost'       => 'integer',
            'produced_qty'      => 'integer',
            'material_cost'     => 'integer',
            'reserve_materials' => 'boolean',
        ];
    }

    public function bom(): BelongsTo
    {
        return $this->belongsTo(Bom::class)->withTrashed();
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class)->withTrashed();
    }

    public function lines(): HasMany
    {
        return $this->hasMany(ManufacturingOrderLine::class);
    }

    /** Null until it is done. */
    public function getTotalCostAttribute(): ?int
    {
        return $this->material_cost === null ? null : $this->material_cost + $this->labour_cost;
    }

    /** The recipe is known by its product, which is logged. */
    protected function unloggedAttributes(): array
    {
        return ['bom_id', 'journal_entry_id'];
    }
}

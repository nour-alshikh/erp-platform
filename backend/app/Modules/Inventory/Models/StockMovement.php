<?php

namespace App\Modules\Inventory\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class StockMovement extends BaseModel
{
    use LogsActivity;

    private bool $isManual = false;

    protected $fillable = [
        'company_id', 'product_id', 'warehouse_id', 'type',
        'qty', 'cost_per_unit', 'reference_type', 'reference_id', 'date',
    ];

    protected function casts(): array
    {
        return [
            'qty'           => 'integer',
            'cost_per_unit' => 'integer',
            'date'          => 'date',
        ];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function reference(): MorphTo
    {
        return $this->morphTo();
    }

    public function activityLabel(): string
    {
        return $this->product?->name ?? '#'.$this->id;
    }

    /** Movements made by a document are part of the log of that document. */
    protected function isActivityLogged(): bool
    {
        return $this->isManual;
    }

    public function logManualMovement(): void
    {
        $this->isManual = true;
        $this->logActivity('created', null, $this->activityValues($this->filledAttributes()));
    }
}

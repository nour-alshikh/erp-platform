<?php

namespace App\Modules\Manufacturing\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Modules\Inventory\Models\Product;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Bill of materials: what `qty` units of a product are made of, and what the work on them costs. */
class Bom extends BaseModel
{
    use LogsActivity;

    protected $fillable = ['company_id', 'product_id', 'qty', 'labour_cost', 'notes'];

    protected function casts(): array
    {
        return ['qty' => 'integer', 'labour_cost' => 'integer'];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class)->withTrashed();
    }

    public function lines(): HasMany
    {
        return $this->hasMany(BomLine::class);
    }

    /** Stock is counted in whole units, so a part of one takes a whole one. @return array<int, int> product id => quantity */
    public function materialsFor(int $qty): array
    {
        return $this->lines->mapWithKeys(fn (BomLine $line) => [$line->product_id => intdiv($line->qty * $qty + $this->qty - 1, $this->qty)])->all();
    }

    public function labourFor(int $qty): int
    {
        return (int) round($this->labour_cost * $qty / $this->qty);
    }

    public function activityLabel(): string
    {
        return $this->product?->name ?? '#'.$this->id;
    }

    public function activityLines(): array
    {
        return $this->lines()->with('product')->get()->map(fn (BomLine $line) => "{$line->product?->name} × {$line->qty}")->all();
    }
}

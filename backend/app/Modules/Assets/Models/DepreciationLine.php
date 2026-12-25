<?php

namespace App\Modules\Assets\Models;

use App\Models\BaseModel;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DepreciationLine extends BaseModel
{
    protected $fillable = ['company_id', 'depreciation_run_id', 'fixed_asset_id', 'amount'];

    protected function casts(): array
    {
        return ['amount' => 'integer'];
    }

    public function run(): BelongsTo
    {
        return $this->belongsTo(DepreciationRun::class, 'depreciation_run_id');
    }

    public function asset(): BelongsTo
    {
        return $this->belongsTo(FixedAsset::class, 'fixed_asset_id');
    }
}

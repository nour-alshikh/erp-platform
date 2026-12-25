<?php

namespace App\Modules\Assets\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** The depreciation of all assets for one month, posted as one entry. */
class DepreciationRun extends BaseModel
{
    use LogsActivity;

    protected $fillable = ['company_id', 'month', 'amount', 'status', 'journal_entry_id'];

    protected function casts(): array
    {
        return ['month' => 'date', 'amount' => 'integer'];
    }

    public function lines(): HasMany
    {
        return $this->hasMany(DepreciationLine::class);
    }

    public function activityLabel(): string
    {
        return $this->month->format('m/Y');
    }
}

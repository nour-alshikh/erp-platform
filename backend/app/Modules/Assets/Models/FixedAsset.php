<?php

namespace App\Modules\Assets\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Settings\Models\Branch;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Something the company uses for years, such as a car or a computer. It loses the same amount every month
 * (straight line) from the month of `depreciation_from` until `life_months` have passed.
 */
class FixedAsset extends BaseModel
{
    use LogsActivity;

    public const CATEGORIES = ['land', 'building', 'vehicle', 'machinery', 'computer', 'furniture', 'other'];

    protected $fillable = [
        'company_id', 'branch_id', 'number', 'name', 'category', 'serial_number', 'notes',
        'source', 'vendor_bill_id', 'purchase_date', 'recorded_on', 'cost', 'tax',
        'salvage_value', 'opening_depreciation', 'life_months', 'depreciation_from', 'accumulated_depreciation',
        'status', 'disposed_on', 'sale_price', 'sale_tax', 'disposal_depreciation', 'cancelled_on',
        'journal_entry_id', 'disposal_entry_id', 'cancel_journal_entry_id',
    ];

    protected function casts(): array
    {
        return [
            'purchase_date'            => 'date',
            'recorded_on'              => 'date',
            'depreciation_from'        => 'date',
            'disposed_on'              => 'date',
            'cancelled_on'             => 'date',
            'cost'                     => 'integer',
            'tax'                      => 'integer',
            'salvage_value'            => 'integer',
            'opening_depreciation'     => 'integer',
            'life_months'              => 'integer',
            'accumulated_depreciation' => 'integer',
            'sale_price'               => 'integer',
            'sale_tax'                 => 'integer',
            'disposal_depreciation'    => 'integer',
        ];
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function vendorBill(): BelongsTo
    {
        return $this->belongsTo(VendorBill::class);
    }

    /** What was taken each month. Runs that were undone are left out. */
    public function depreciationLines(): HasMany
    {
        return $this->hasMany(DepreciationLine::class)->whereHas('run', fn ($q) => $q->where('status', 'posted'));
    }

    /** Everything that should have been taken by the end of a month, including what was taken before the asset was entered. */
    public function depreciationBy(CarbonInterface $month): int
    {
        if (! $this->life_months || ! $this->depreciation_from) {
            return $this->opening_depreciation;
        }

        $from   = $this->depreciation_from;
        $months = ($month->year - $from->year) * 12 + $month->month - $from->month + 1;
        $months = min(max($months, 0), $this->life_months);

        // From the total each time, so the months add up to it whatever the rounding.
        return $this->opening_depreciation + intdiv($this->depreciable * $months, $this->life_months);
    }

    /** What is left to take over the life of the asset. */
    public function getDepreciableAttribute(): int
    {
        return $this->cost - $this->salvage_value - $this->opening_depreciation;
    }

    public function getMonthlyDepreciationAttribute(): int
    {
        return $this->life_months ? intdiv($this->depreciable, $this->life_months) : 0;
    }

    public function getBookValueAttribute(): int
    {
        return $this->status === 'active' ? $this->cost - $this->accumulated_depreciation : 0;
    }

    public function hasDepreciated(): bool
    {
        return $this->accumulated_depreciation !== $this->opening_depreciation;
    }

    public function activityLabel(): string
    {
        return "{$this->number} {$this->name}";
    }

    /** The monthly depreciation is logged once, with its run. */
    protected function unloggedAttributes(): array
    {
        return ['journal_entry_id', 'disposal_entry_id', 'cancel_journal_entry_id', 'accumulated_depreciation', 'disposal_depreciation'];
    }
}

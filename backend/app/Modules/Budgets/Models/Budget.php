<?php

namespace App\Modules\Budgets\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Modules\Settings\Models\Branch;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * The income and expenses planned for one financial year, of the whole company or of one branch.
 * The budgets of the branches are not added to the one of the company: each is compared with its own actuals.
 */
class Budget extends BaseModel
{
    use LogsActivity;

    protected $fillable = ['company_id', 'branch_id', 'year_start', 'revenue', 'expenses'];

    protected function casts(): array
    {
        return ['year_start' => 'immutable_date', 'revenue' => 'integer', 'expenses' => 'integer'];
    }

    /** The name of a deleted branch is still shown. */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class)->withTrashed();
    }

    public function lines(): HasMany
    {
        return $this->hasMany(BudgetLine::class);
    }

    /** @return string[] the twelve months as 2026-03 */
    public function months(): array
    {
        return array_map(fn (int $i) => $this->year_start->addMonths($i)->format('Y-m'), range(0, 11));
    }

    public function yearEnd(): CarbonImmutable
    {
        return $this->year_start->addMonths(12)->subDay();
    }

    /** "2026", or "2026/2027" for a year that does not start in January. */
    public function yearName(): string
    {
        return implode('/', array_unique([$this->year_start->year, $this->yearEnd()->year]));
    }

    /** @return array<int, int[]> account id => twelve amounts, by account code */
    public function amounts(): array
    {
        $months = array_flip($this->months());

        return $this->lines->sortBy('account.code')->groupBy('account_id')->map(function ($lines) use ($months) {
            $amounts = array_fill(0, 12, 0);
            foreach ($lines as $line) {
                $amounts[$months[$line->month->format('Y-m')]] = $line->amount;
            }

            return $amounts;
        })->all();
    }

    public function activityLabel(): string
    {
        return implode(' · ', array_filter([$this->yearName(), $this->branch?->name]));
    }

    public function activityLines(): array
    {
        $accounts = $this->load('lines.account')->lines->pluck('account', 'account_id');

        return collect($this->amounts())->map(function (array $amounts, int $id) use ($accounts) {
            $text = count(array_unique($amounts)) === 1 ? '12 × '.money($amounts[0]) : implode(' / ', array_map('money', $amounts));

            return "{$accounts[$id]->code} {$accounts[$id]->name}: {$text}";
        })->values()->all();
    }
}

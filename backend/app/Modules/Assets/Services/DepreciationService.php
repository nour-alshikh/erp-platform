<?php

namespace App\Modules\Assets\Services;

use App\Base\BaseService;
use App\Modules\Accounting\Services\AccountingService;
use App\Modules\Assets\Models\FixedAsset;
use App\Modules\Assets\Repositories\Interfaces\DepreciationRunRepositoryInterface;
use App\Modules\Assets\Repositories\Interfaces\FixedAssetRepositoryInterface;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Takes the monthly depreciation of all assets. Each month gets what is missing up to its end, so an asset that
 * was entered late catches up in the next month taken, and nothing is taken twice.
 */
class DepreciationService extends BaseService
{
    public function __construct(
        private readonly DepreciationRunRepositoryInterface $runs,
        private readonly FixedAssetRepositoryInterface $assets,
        private readonly CompanyRepositoryInterface $companies,
        private readonly AccountingService $accounting,
    ) {}

    public function list(array $filters): LengthAwarePaginator
    {
        return $this->runs->list($filters);
    }

    /** What assets are worth, and the depreciation of finished months that was not taken yet. */
    public function summary(): array
    {
        $totals = $this->assets->totals();
        $last   = $this->runs->last();

        return $totals + [
            'book_value'  => $totals['cost'] - $totals['accumulated'],
            'last_run_id' => $last?->id,
            'last_month'  => $last?->month->toDateString(),
            'due'         => array_map(fn (array $due) => ['month' => $due['month']->toDateString(), 'amount' => array_sum($due['amounts'])], $this->due()),
        ];
    }

    /**
     * The months that are due, up to the last finished one or the one given.
     *
     * @return array<int, array{month: Carbon, amounts: array<int, int>}> month: its last day; amounts: asset id => cents
     */
    public function due(?Carbon $through = null, ?Collection $assets = null): array
    {
        $through = ($through ?? now()->startOfMonth()->subDay())->copy()->startOfMonth();
        $assets ??= $this->assets->depreciating();

        if ($assets->isEmpty()) {
            return [];
        }

        // Never before a month that was already taken: its entry stays as it is.
        $month = Carbon::parse(max($assets->min('depreciation_from')->toDateString(), $this->runs->last()?->month->startOfMonth()->toDateString() ?? ''));
        $taken = $assets->pluck('accumulated_depreciation', 'id')->all();
        $due   = [];

        for (; $month <= $through; $month = $month->copy()->addMonth()) {
            $amounts = [];
            foreach ($assets as $asset) {
                $amount = $asset->depreciationBy($month) - $taken[$asset->id];
                if ($amount > 0) {
                    $amounts[$asset->id] = $amount;
                    $taken[$asset->id]  += $amount;
                }
            }
            if ($amounts) {
                $due[] = ['month' => $month->copy()->endOfMonth()->startOfDay(), 'amounts' => $amounts];
            }
        }

        return $due;
    }

    /** Posts every month that is due up to the end of $through, written as 2026-03. */
    public function record(string $through, int $companyId): array
    {
        return DB::transaction(function () use ($through, $companyId) {
            // Two users must not take the same month.
            $this->companies->lock($companyId);
            $assets = $this->assets->depreciating(lock: true);
            $due    = $this->due(Carbon::createFromFormat('!Y-m', $through), $assets);

            if (! $due) {
                throw ValidationException::withMessages(['through' => __('There is no depreciation to record up to this month.')]);
            }

            foreach ($due as ['month' => $month, 'amounts' => $amounts]) {
                $this->post($month, $amounts, $assets->keyBy('id'), $companyId);
            }

            return $this->summary();
        });
    }

    /** Undoes the newest month, on the same date. */
    public function cancel(int $id, int $companyId): array
    {
        return DB::transaction(function () use ($id, $companyId) {
            $this->companies->lock($companyId);
            $run = $this->runs->findOrFail($id);

            if ($run->status !== 'posted' || $run->id !== $this->runs->last()?->id) {
                throw ValidationException::withMessages(['status' => __('Only the last month recorded can be undone.')]);
            }

            foreach ($run->lines as $line) {
                $asset = $this->assets->lock($line->fixed_asset_id);
                if ($asset->status !== 'active') {
                    throw ValidationException::withMessages(['status' => __(':asset was sold or scrapped after this month. Undo that first.', ['asset' => $asset->activityLabel()])]);
                }
                $this->assets->addDepreciation($asset, -$line->amount);
            }

            $this->accounting->reverseEntry($run->journal_entry_id, $run->month->toDateString());
            $this->runs->update($run, ['status' => 'cancelled']);

            return $this->summary();
        });
    }

    private function post(Carbon $month, array $amounts, Collection $assets, int $companyId): void
    {
        $run      = $this->runs->add($companyId, $month->toDateString(), $amounts);
        $branches = [];

        foreach ($amounts as $assetId => $amount) {
            /** @var FixedAsset $asset */
            $asset = $assets[$assetId];
            $this->assets->addDepreciation($asset, $amount);
            $branches[$asset->branch_id ?? 0] = ($branches[$asset->branch_id ?? 0] ?? 0) + $amount;
        }

        $entry = $this->accounting->postAmounts([
            '5110' => $branches,
            '1120' => array_map(fn (int $amount) => -$amount, $branches),
        ], [
            'date'        => $month->toDateString(),
            'reference'   => 'DEP-'.$month->format('Y-m'),
            'description' => 'Depreciation '.$month->format('m/Y'),
            'source_type' => 'depreciation_run',
            'source_id'   => $run->id,
        ], $companyId);

        $this->runs->update($run, ['journal_entry_id' => $entry->id]);
    }
}

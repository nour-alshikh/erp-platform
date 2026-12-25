<?php

namespace App\Modules\Assets\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Modules\Accounting\Repositories\Interfaces\BankRepositoryInterface;
use App\Modules\Accounting\Repositories\Interfaces\VoucherRepositoryInterface;
use App\Modules\Accounting\Services\AccountingService;
use App\Modules\Accounting\Services\VoucherService;
use App\Modules\Assets\Models\FixedAsset;
use App\Modules\Assets\Repositories\Interfaces\FixedAssetRepositoryInterface;
use App\Modules\Purchasing\Models\VendorBill;
use App\Modules\Purchasing\Repositories\Interfaces\VendorBillRepositoryInterface;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Carbon\Carbon;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Buying, selling and scrapping fixed assets. The cost is on 1110 and what was depreciated on 1120, and both
 * always equal the total of the assets in use.
 */
class AssetService extends BaseService
{
    /** `source_type` of the entry. Assets that were already owned are not a purchase in the VAT return. */
    private const ENTRY_SOURCES = ['cash' => 'fixed_asset', 'vendor' => 'fixed_asset', 'owned' => 'owned_asset'];

    /** What can change after the first depreciation. */
    private const DETAILS = ['name', 'category', 'serial_number', 'notes', 'branch_id'];

    public function __construct(
        private readonly FixedAssetRepositoryInterface $assets,
        private readonly CompanyRepositoryInterface $companies,
        private readonly VoucherRepositoryInterface $parties,
        private readonly VendorBillRepositoryInterface $bills,
        private readonly BankRepositoryInterface $bank,
        private readonly VoucherService $vouchers,
        private readonly AccountingService $accounting,
    ) {}

    public function list(array $filters): LengthAwarePaginator
    {
        return $this->assets->list($filters);
    }

    public function get(int $id): FixedAsset
    {
        return $this->assets->findOrFail($id);
    }

    public function create(array $data, int $companyId): FixedAsset
    {
        return DB::transaction(function () use ($data, $companyId) {
            // Numbers are given one at a time.
            $this->companies->lock($companyId);

            $opening = $data['opening_depreciation'] ?? 0;
            $tax     = MoneyHelper::percent($data['cost'], (float) ($data['tax_rate'] ?? 0));
            $bill    = $data['source'] === 'vendor' ? $this->addBill($data, $tax, $companyId) : null;

            $asset = $this->assets->create([
                'company_id'               => $companyId,
                'number'                   => $this->assets->nextNumber(),
                'source'                   => $data['source'],
                'vendor_bill_id'           => $bill?->id,
                'purchase_date'            => $data['purchase_date'],
                'recorded_on'              => $data['recorded_on'] ?? $data['purchase_date'],
                'cost'                     => $data['cost'],
                'tax'                      => $tax,
                'opening_depreciation'     => $opening,
                'accumulated_depreciation' => $opening,
                'status'                   => 'active',
            ] + $this->details($data) + $this->plan($data));

            $total = $asset->cost + $tax;
            // Joined with + because spreading an array would renumber the codes.
            $entry = $this->accounting->postAmounts([
                '1110' => $asset->cost,
                '1060' => $tax,
                '1120' => -$opening,
            ] + $this->paidFrom($data, $total - $opening, $companyId), [
                'date'        => $asset->recorded_on->toDateString(),
                'type'        => $data['source'] === 'owned' ? 'manual' : 'purchase',
                'description' => "Fixed asset — {$asset->name}",
                'source_type' => self::ENTRY_SOURCES[$asset->source],
            ] + $this->entryOf($asset), $companyId);
            $this->assets->update($asset, ['journal_entry_id' => $entry->id]);

            return $this->assets->findOrFail($asset->id);
        });
    }

    /** The value and the life can only change before the first depreciation. */
    public function update(int $id, array $data): FixedAsset
    {
        return DB::transaction(function () use ($id, $data) {
            $asset = $this->lockActive($id);
            $plan  = $this->plan($data, $asset);

            if ($asset->hasDepreciated()) {
                $asset->fill($plan);
                if ($asset->isDirty(array_keys($plan))) {
                    throw ValidationException::withMessages(['life_months' => __('Depreciation has started, so the life and the final value cannot change.')]);
                }
            }
            if ($plan['salvage_value'] + $asset->opening_depreciation > $asset->cost) {
                throw ValidationException::withMessages(['salvage_value' => __('The final value and the depreciation already taken are more than the cost.')]);
            }
            if ($plan['depreciation_from'] && $plan['depreciation_from'] < $asset->recorded_on->startOfMonth()->toDateString()) {
                throw ValidationException::withMessages(['depreciation_from' => __('Depreciation cannot start before the month the asset was recorded.')]);
            }

            $this->assets->update($asset, $this->details($data) + $plan);

            return $this->assets->findOrFail($id);
        });
    }

    /**
     * Sells or scraps an asset. Its depreciation ends with the month before, whatever was recorded until now,
     * and the rest of its value is compared with the price.
     */
    public function dispose(int $id, array $data): FixedAsset
    {
        return DB::transaction(function () use ($id, $data) {
            $asset = $this->lockActive($id);

            if ($data['date'] < $asset->recorded_on->toDateString()) {
                throw ValidationException::withMessages(['date' => __('The date cannot be before the asset was recorded.')]);
            }

            $sold    = $data['type'] === 'sold';
            $price   = $sold ? $data['price'] : 0;
            $tax     = $sold ? MoneyHelper::percent($price, (float) ($data['tax_rate'] ?? 0)) : 0;
            $taken   = $asset->accumulated_depreciation;
            $missing = $asset->depreciationBy(Carbon::parse($data['date'])->startOfMonth()->subDay()) - $taken;
            $gain    = $price - ($asset->cost - $taken - $missing);

            $entry = $this->accounting->postAmounts([
                '1110' => -$asset->cost,
                '1120' => $taken,
                '5110' => $missing,
                '2050' => -$tax,
                $gain > 0 ? '4110' : '5120' => -$gain,
            ] + ($sold ? $this->cash($data, $price + $tax, $asset->company_id) : []), [
                'date'        => $data['date'],
                'description' => ($sold ? 'Asset sold' : 'Asset scrapped')." — {$asset->name}",
                'source_type' => 'asset_disposal',
            ] + $this->entryOf($asset), $asset->company_id);

            $this->assets->update($asset, [
                'status'                   => $data['type'],
                'disposed_on'              => $data['date'],
                'sale_price'               => $sold ? $price : null,
                'sale_tax'                 => $sold ? $tax : null,
                'accumulated_depreciation' => $taken + $missing,
                'disposal_depreciation'    => $missing,
                'disposal_entry_id'        => $entry->id,
            ]);

            return $this->assets->findOrFail($id);
        });
    }

    /** Puts a sold or scrapped asset back in use. */
    public function undoDisposal(int $id): FixedAsset
    {
        return DB::transaction(function () use ($id) {
            $asset = $this->assets->lock($id);

            if (! in_array($asset->status, ['sold', 'scrapped'], true)) {
                throw ValidationException::withMessages(['status' => __('This asset was not sold or scrapped.')]);
            }
            $this->assertNotMatched($asset->disposal_entry_id);

            // On the same date, so no report shows the asset as gone.
            $this->accounting->reverseEntry($asset->disposal_entry_id, $asset->disposed_on->toDateString());
            $this->assets->update($asset, [
                'status'                   => 'active',
                'disposed_on'              => null,
                'sale_price'               => null,
                'sale_tax'                 => null,
                'accumulated_depreciation' => $asset->accumulated_depreciation - $asset->disposal_depreciation,
                'disposal_depreciation'    => null,
                'disposal_entry_id'        => null,
            ]);

            return $this->assets->findOrFail($id);
        });
    }

    /** For an asset that was entered by mistake. */
    public function cancel(int $id): FixedAsset
    {
        return DB::transaction(function () use ($id) {
            $asset = $this->lockActive($id);

            if ($asset->hasDepreciated()) {
                throw ValidationException::withMessages(['status' => __('This asset has depreciation. Undo those months first, or sell or scrap the asset.')]);
            }
            $this->assertNotMatched($asset->journal_entry_id);

            if ($bill = $asset->vendorBill) {
                if (! $this->assets->removeBill($bill)) {
                    throw ValidationException::withMessages(['status' => __('Bill :number has payments. Cancel them first.', ['number' => $bill->bill_number])]);
                }
                $this->parties->changePartyBalance($bill->vendor, -$bill->total);
            }

            $date     = max(now()->toDateString(), $asset->recorded_on->toDateString());
            // The bill is gone from the vendor's statement on every date, so its entry must be too.
            $reversal = $this->accounting->reverseEntry($asset->journal_entry_id, $bill ? $asset->recorded_on->toDateString() : $date);
            $this->assets->update($asset, ['status' => 'cancelled', 'cancelled_on' => $date, 'cancel_journal_entry_id' => $reversal->id]);

            return $this->assets->findOrFail($id);
        });
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function lockActive(int $id): FixedAsset
    {
        $asset = $this->assets->lock($id);

        if ($asset->status !== 'active') {
            throw ValidationException::withMessages(['status' => __('This asset is no longer in use.')]);
        }

        return $asset;
    }

    private function assertNotMatched(int $entryId): void
    {
        if ($this->bank->lockIsMatched($entryId)) {
            throw ValidationException::withMessages(['status' => __('This amount is matched with a bank statement. Undo the match first.')]);
        }
    }

    private function details(array $data): array
    {
        return array_intersect_key($data, array_flip(self::DETAILS));
    }

    /** How the asset loses value. Without a life it does not. */
    private function plan(array $data, ?FixedAsset $asset = null): array
    {
        $life = $data['category'] === 'land' ? null : ($data['life_months'] ?? null);
        $from = $data['depreciation_from'] ?? $asset?->depreciation_from ?? $asset?->recorded_on ?? $data['recorded_on'] ?? $data['purchase_date'];

        return [
            'life_months'       => $life,
            'salvage_value'     => $life ? ($data['salvage_value'] ?? 0) : 0,
            'depreciation_from' => $life ? Carbon::parse($from)->startOfMonth()->toDateString() : null,
        ];
    }

    private function entryOf(FixedAsset $asset): array
    {
        return ['reference' => $asset->number, 'source_id' => $asset->id, 'branch_id' => $asset->branch_id];
    }

    /** The other side of the purchase, ready for postAmounts. */
    private function paidFrom(array $data, int $amount, int $companyId): array
    {
        return match ($data['source']) {
            'cash'   => $this->cash($data, -$amount, $companyId),
            'vendor' => ['2010' => -$amount],
            'owned'  => $this->alreadyIn($data['counter_account_id'] ?? null, $amount),
        };
    }

    private function cash(array $data, int $debit, int $companyId): array
    {
        return [$this->vouchers->cashAccount($data, $companyId)->code => $debit];
    }

    /** An asset that was already owned: its value comes out of the account that holds it now, or from the owner's equity. */
    private function alreadyIn(?int $accountId, int $amount): array
    {
        return [$accountId ? $this->vouchers->freeAccount($accountId)->code : '3010' => -$amount];
    }

    private function addBill(array $data, int $tax, int $companyId): VendorBill
    {
        $vendor = $this->parties->findParty('vendor', $data['vendor_id']);
        $total  = $data['cost'] + $tax;

        $bill = $this->bills->create([
            'company_id'  => $companyId,
            'vendor_id'   => $vendor->id,
            'bill_number' => $this->bills->nextBillNumber(),
            'date'        => $data['purchase_date'],
            'due_date'    => $data['due_date'] ?? Carbon::parse($data['purchase_date'])->addDays($vendor->payment_terms_days)->toDateString(),
            'status'      => 'unpaid',
            'tax'         => $tax,
            'total'       => $total,
            'paid_amount' => 0,
        ]);
        $this->parties->changePartyBalance($vendor, $total);

        return $bill;
    }
}

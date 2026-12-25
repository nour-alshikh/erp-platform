<?php

namespace App\Modules\Assets\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FixedAssetResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                       => $this->id,
            'number'                   => $this->number,
            'name'                     => $this->name,
            'category'                 => $this->category,
            'serial_number'            => $this->serial_number,
            'notes'                    => $this->notes,
            'branch'                   => $this->branch?->only(['id', 'name']),
            'source'                   => $this->source,
            'purchase_date'            => $this->purchase_date->toDateString(),
            'recorded_on'              => $this->recorded_on->toDateString(),
            'cost'                     => $this->cost,
            'tax'                      => $this->tax,
            'salvage_value'            => $this->salvage_value,
            'opening_depreciation'     => $this->opening_depreciation,
            'life_months'              => $this->life_months,
            'depreciation_from'        => $this->depreciation_from?->toDateString(),
            'monthly_depreciation'     => $this->monthly_depreciation,
            'accumulated_depreciation' => $this->accumulated_depreciation,
            'has_depreciated'          => $this->hasDepreciated(),
            'book_value'               => $this->book_value,
            'status'                   => $this->status,
            'disposed_on'              => $this->disposed_on?->toDateString(),
            'sale_price'               => $this->sale_price,
            'sale_tax'                 => $this->sale_tax,
            'disposal_depreciation'    => $this->disposal_depreciation,
            // What the asset was sold for less what it was still worth. Below zero is a loss.
            'disposal_gain'            => $this->disposed_on ? (int) $this->sale_price - ($this->cost - $this->accumulated_depreciation) : null,
            'cancelled_on'             => $this->cancelled_on?->toDateString(),
            'journal_entry_id'         => $this->journal_entry_id,
            'disposal_entry_id'        => $this->disposal_entry_id,
            'cancel_journal_entry_id'  => $this->cancel_journal_entry_id,
            'bill'                     => $this->whenLoaded('vendorBill', fn () => $this->vendorBill ? [
                'number' => $this->vendorBill->bill_number, 'vendor' => $this->vendorBill->vendor?->name,
            ] : null),
            'depreciation'             => $this->whenLoaded('depreciationLines', fn () => $this->depreciationLines->sortByDesc('id')->values()->map(fn ($line) => [
                'id' => $line->id, 'month' => $line->run->month->toDateString(), 'amount' => $line->amount, 'journal_entry_id' => $line->run->journal_entry_id,
            ])),
        ];
    }
}

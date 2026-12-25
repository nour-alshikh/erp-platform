<?php

namespace App\Modules\Assets\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DepreciationRunResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'               => $this->id,
            'month'            => $this->month->toDateString(),
            'amount'           => $this->amount,
            'status'           => $this->status,
            'journal_entry_id' => $this->journal_entry_id,
            'lines'            => $this->lines->map(fn ($line) => [
                'id' => $line->id, 'asset_id' => $line->fixed_asset_id, 'number' => $line->asset?->number, 'name' => $line->asset?->name, 'amount' => $line->amount,
            ]),
        ];
    }
}

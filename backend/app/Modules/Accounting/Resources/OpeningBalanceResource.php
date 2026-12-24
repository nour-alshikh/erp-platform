<?php

namespace App\Modules\Accounting\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OpeningBalanceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'is_saved'         => $this->opening_date !== null,
            'date'             => $this->opening_date?->toDateString(),
            'journal_entry_id' => $this->opening_entry_id,
        ];
    }
}

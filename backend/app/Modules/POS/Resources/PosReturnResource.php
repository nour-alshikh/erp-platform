<?php

namespace App\Modules\POS\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PosReturnResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                 => $this->id,
            'return_number'      => $this->return_number,
            'date'               => $this->date->toDateTimeString(),
            'cancelled_on'       => $this->cancelled_on?->toDateString(),
            'transaction_number' => $this->transaction?->transaction_number,
            'pos_session_id'     => $this->pos_session_id,
            'method'             => $this->method,
            'tax'                => $this->tax,
            'total'              => $this->total,
            'notes'              => $this->notes,
            'journal_entry_id'   => $this->journal_entry_id,
            'lines'              => $this->lines->map(fn ($l) => [
                'id'      => $l->id,
                'product' => $l->product?->only(['id', 'name']),
                'qty'     => $l->qty,
                'total'   => $l->total,
                'tax'     => $l->tax,
            ]),
        ];
    }
}

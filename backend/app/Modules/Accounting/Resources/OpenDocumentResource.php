<?php

namespace App\Modules\Accounting\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** An unpaid invoice or vendor bill, as offered when creating a voucher. */
class OpenDocumentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'number'      => $this->invoice_number ?? $this->bill_number,
            'date'        => $this->date->toDateString(),
            'due_date'    => $this->due_date?->toDateString(),
            'currency'    => $this->currency,
            'exchange_rate' => (float) $this->exchange_rate,
            'total'       => $this->total,
            'balance_due' => $this->balance_due,
        ];
    }
}

<?php

namespace App\Modules\Purchasing\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorBillResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'bill_number' => $this->bill_number,
            'date'        => $this->date?->toDateString(),
            'due_date'    => $this->due_date?->toDateString(),
            'status'      => $this->status,
            'is_opening'  => $this->is_opening,
            'currency'    => $this->currency,
            'exchange_rate' => (float) $this->exchange_rate,
            'base_total'  => $this->base_total,
            'tax'         => $this->tax,
            'total'       => $this->total,
            'paid_amount' => $this->paid_amount,
            'credited_amount' => $this->credited_amount,
            'balance_due' => $this->balance_due,
            'vendor_id'   => $this->vendor_id,
            'vendor'      => $this->whenLoaded('vendor', fn () => [
                'id'   => $this->vendor->id,
                'name' => $this->vendor->name,
            ]),
            'payments' => $this->whenLoaded('payments', fn () =>
                $this->payments->map(fn ($p) => [
                'voucher_id' => $p->voucher_id,
                'number'     => $p->voucher->number,
                'amount'     => $p->amount,
                'date'       => $p->voucher->date->toDateString(),
                'method'     => $p->voucher->method,
                'notes'      => $p->voucher->notes,
            ])
            ),
        ];
    }
}

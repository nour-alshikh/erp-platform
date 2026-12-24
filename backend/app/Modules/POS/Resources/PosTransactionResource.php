<?php

namespace App\Modules\POS\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PosTransactionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                 => $this->id,
            'transaction_number' => $this->transaction_number,
            'date'               => $this->date?->toDateTimeString(),
            'subtotal'           => $this->subtotal,
            'discount'           => $this->discount,
            'tax'                => $this->tax,
            'total'              => $this->total,
            'status'             => $this->status,
            'returned_total'     => $this->whenLoaded('returns', fn () => (int) $this->returns->sum('total')),
            'pos_session_id'     => $this->pos_session_id,
            'cashier'            => $this->whenLoaded('session', fn () => $this->session->openedBy?->name),
            'lines'              => $this->whenLoaded('lines', fn () =>
                $this->lines->map(fn ($l) => [
                    'id'           => $l->id,
                    'product_id'   => $l->product_id,
                    'product'      => $l->relationLoaded('product')
                        ? ['id' => $l->product->id, 'name' => $l->product->name]
                        : null,
                    'qty'          => $l->qty,
                    'returned_qty' => $l->relationLoaded('returnLines') ? (int) $l->returnLines->sum('qty') : 0,
                    'unit_price'   => $l->unit_price,
                    'cost_per_unit' => $l->cost_per_unit,
                    'discount'     => $l->discount,
                    'total'        => $l->total,
                    'tax_rate'     => $l->tax_rate,
                    'tax'          => $l->tax,
                ])
            ),
            'payments' => $this->whenLoaded('payments', fn () =>
                $this->payments->map(fn ($p) => [
                    'id'     => $p->id,
                    'method' => $p->method,
                    'amount' => $p->amount,
                ])
            ),
        ];
    }
}

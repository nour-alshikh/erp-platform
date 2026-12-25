<?php

namespace App\Modules\Sales\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InvoiceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'             => $this->id,
            'invoice_number' => $this->invoice_number,
            'sales_order_id' => $this->sales_order_id,
            'customer'       => new CustomerResource($this->whenLoaded('customer')),
            'warehouse'      => $this->whenLoaded('warehouse', fn () => $this->warehouse?->only(['id', 'name'])),
            'date'           => $this->date?->toDateString(),
            'due_date'       => $this->due_date?->toDateString(),
            'status'         => $this->status,
            'cancelled_on'   => $this->cancelled_on?->toDateString(),
            'is_opening'     => $this->is_opening,
            'currency'       => $this->currency,
            'exchange_rate'  => (float) $this->exchange_rate,
            'base_total'     => $this->base_total,
            'subtotal'       => $this->subtotal,
            'tax'            => $this->tax,
            'total'          => $this->total,
            'paid_amount'    => $this->paid_amount,
            'credited_amount' => $this->credited_amount,
            'balance_due'    => $this->balance_due,
            'lines'          => $this->whenLoaded('lines', fn () => $this->lines->map(fn ($l) => [
                'id'         => $l->id,
                'product_id' => $l->product_id,
                'product'    => $l->product ? ['id' => $l->product->id, 'name' => $l->product->name] : null,
                'qty'        => $l->qty,
                'returned_qty' => (int) $l->returnLines->sum('qty'),
                'unit_price' => $l->unit_price,
                'total'      => $l->total,
                'tax_rate'   => $l->tax_rate,
                'tax'        => $l->tax,
            ])),
            'returns'        => $this->whenLoaded('returnNotes', fn () => $this->returnNotes->map(fn ($n) => [
                'id'     => $n->id,
                'number' => $n->number,
                'date'   => $n->date->toDateString(),
                'total'  => $n->total,
            ])),
            'payments'       => $this->whenLoaded('payments', fn () => $this->payments->map(fn ($p) => [
                'voucher_id' => $p->voucher_id,
                'number'     => $p->voucher->number,
                'amount'     => $p->amount,
                'date'       => $p->voucher->date->toDateString(),
                'method'     => $p->voucher->method,
                'notes'      => $p->voucher->notes,
            ])),
        ];
    }
}

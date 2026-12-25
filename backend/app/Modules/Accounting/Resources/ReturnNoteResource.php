<?php

namespace App\Modules\Accounting\Resources;

use App\Modules\Settings\Services\CompanyService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ReturnNoteResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'               => $this->id,
            'type'             => $this->type,
            'number'           => $this->number,
            'date'             => $this->date->toDateString(),
            'cancelled_on'     => $this->cancelled_on?->toDateString(),
            'party'            => $this->party ? ['id' => $this->party->id, 'name' => $this->party->name] : null,
            'document_number'  => $this->invoice?->invoice_number ?? $this->vendorBill?->bill_number,
            'currency'         => $this->currency,
            'exchange_rate'    => (float) $this->exchange_rate,
            'base_total'       => $this->base_total,
            'tax'              => $this->tax,
            'total'            => $this->total,
            'applied_amount'   => $this->applied_amount,
            'remaining'        => $this->remaining,
            'notes'            => $this->notes,
            'journal_entry_id' => $this->journal_entry_id,
            'warehouse'        => $this->whenLoaded('warehouse', fn () => $this->warehouse?->only(['id', 'name'])),
            'lines'            => $this->whenLoaded('lines', fn () => $this->lines->map(fn ($l) => [
                'id'      => $l->id,
                'product' => $l->product?->only(['id', 'name']),
                'qty'     => $l->qty,
                'total'   => $l->total,
                'tax'     => $l->tax,
            ])),
            'allocations'      => $this->whenLoaded('allocations', fn () => $this->allocations->map(fn ($a) => [
                'id'     => $a->id,
                'number' => $a->invoice?->invoice_number ?? $a->vendorBill?->bill_number,
                'amount' => $a->amount,
            ])),
            'refunds'          => $this->whenLoaded('refunds', fn () => $this->refunds->map(fn ($v) => [
                'voucher_id' => $v->id,
                'number'     => $v->number,
                'date'       => $v->date->toDateString(),
                'amount'     => $v->amount,
            ])),
            'company'          => $this->whenLoaded('company', fn () => [
                'name'       => $this->company->name,
                'address'    => $this->company->address,
                'tax_number' => $this->company->tax_number,
                'currency'   => $this->company->currency,
                'logo'       => CompanyService::logoData($this->company),
            ]),
        ];
    }
}

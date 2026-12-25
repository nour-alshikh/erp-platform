<?php

namespace App\Modules\Accounting\Resources;

use App\Helpers\BuiltinText;
use App\Modules\Settings\Services\CompanyService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VoucherResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $account = fn ($a) => $a ? ['id' => $a->id, 'code' => $a->code, 'name' => BuiltinText::translate($a->name)] : null;

        return [
            'id'                      => $this->id,
            'type'                    => $this->type,
            'number'                  => $this->number,
            'date'                    => $this->date->toDateString(),
            'amount'                  => $this->amount,
            'currency'                => $this->currency,
            'exchange_rate'           => (float) $this->exchange_rate,
            'base_amount'             => $this->base_amount,
            // In the company's currency: above zero is a gain on a receipt and a loss on a payment.
            'exchange_difference'     => $this->total_exchange_difference,
            'unallocated'             => $this->unallocated,
            'method'                  => $this->method,
            'reference'               => $this->reference,
            'notes'                   => $this->notes,
            'branch'                  => $this->branch?->only(['id', 'name']),
            'party_type'              => $this->party_type,
            'party'                   => $this->party ? ['id' => $this->party->id, 'name' => $this->party->name] : null,
            'return_note'             => $this->returnNote
                ? ['id' => $this->returnNote->id, 'type' => $this->returnNote->type, 'number' => $this->returnNote->number] : null,
            'cash_account'            => $account($this->cashAccount),
            'counter_account'         => $account($this->counterAccount),
            'status'                  => $this->status,
            'cancelled_on'            => $this->cancelled_on?->toDateString(),
            'journal_entry_id'        => $this->journal_entry_id,
            'cancel_journal_entry_id' => $this->cancel_journal_entry_id,
            'allocations'             => $this->allocations->map(fn ($a) => [
                'id'          => $a->id,
                'document_id' => $a->invoice_id ?? $a->vendor_bill_id,
                'number'      => $a->invoice?->invoice_number ?? $a->vendorBill?->bill_number,
                'amount'      => $a->amount,
            ]),
            'company' => $this->whenLoaded('company', fn () => [
                'name'       => $this->company->name,
                'address'    => $this->company->address,
                'tax_number' => $this->company->tax_number,
                'currency'   => $this->company->currency,
                'logo'       => CompanyService::logoData($this->company),
            ]),
        ];
    }
}

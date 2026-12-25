<?php

namespace App\Modules\CRM\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OpportunityResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'title'       => $this->title,
            'party'       => $this->partyName(),
            'lead'        => $this->lead?->only(['id', 'name']),
            'customer'    => $this->customer?->only(['id', 'name']),
            'amount'      => $this->amount,
            'stage'       => $this->stage,
            'expected_on' => $this->expected_on?->toDateString(),
            'closed_on'   => $this->closed_on?->toDateString(),
            'lost_reason' => $this->lost_reason,
            'notes'       => $this->notes,
            'assigned_to' => $this->assignedTo?->only(['id', 'name']),
            'quotations'  => $this->whenLoaded('quotations', fn () => $this->quotations->map(fn ($quotation) => [
                'id' => $quotation->id, 'date' => $quotation->date->toDateString(), 'status' => $quotation->status,
                'total' => $quotation->total, 'currency' => $quotation->currency, 'order_id' => $quotation->salesOrder?->id,
            ])),
            'follow_ups'  => FollowUpResource::collection($this->whenLoaded('history')),
        ];
    }
}

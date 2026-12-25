<?php

namespace App\Modules\CRM\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class LeadResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'            => $this->id,
            'name'          => $this->name,
            'company_name'  => $this->company_name,
            'phone'         => $this->phone,
            'email'         => $this->email,
            'source'        => $this->source,
            'notes'         => $this->notes,
            'status'        => $this->status,
            'assigned_to'   => $this->assignedTo?->only(['id', 'name']),
            'customer'      => $this->customer?->only(['id', 'name']),
            'created_on'    => $this->created_at->toDateString(),
            'opportunities' => OpportunityResource::collection($this->whenLoaded('opportunities')),
            'follow_ups'    => FollowUpResource::collection($this->whenLoaded('history')),
        ];
    }
}

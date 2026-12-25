<?php

namespace App\Modules\CRM\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FollowUpResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'type'        => $this->type,
            'due_on'      => $this->due_on->toDateString(),
            'notes'       => $this->notes,
            'done_on'     => $this->done_on?->toDateString(),
            'result'      => $this->result,
            'assigned_to' => $this->assignedTo?->only(['id', 'name']),
            'lead'        => $this->lead?->only(['id', 'name', 'company_name', 'phone']),
            'opportunity' => $this->opportunity ? [
                'id' => $this->opportunity->id, 'title' => $this->opportunity->title, 'party' => $this->opportunity->partyName(),
                'phone' => $this->opportunity->customer?->phone ?? $this->opportunity->lead?->phone,
            ] : null,
        ];
    }
}

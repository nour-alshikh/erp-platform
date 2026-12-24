<?php

namespace App\Modules\Settings\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A row of the companies screen. */
class CompanySummaryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'name'        => $this->name,
            'currency'    => $this->currency,
            'is_active'   => $this->is_active,
            'is_current'  => $this->id === $request->user()->company_id,
            'users_count' => $this->whenCounted('users'),
        ];
    }
}

<?php

namespace App\Modules\Settings\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BranchResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'               => $this->id,
            'name'             => $this->name,
            'address'          => $this->address,
            'phone'            => $this->phone,
            'warehouses_count' => $this->whenCounted('warehouses'),
            'employees_count'  => $this->whenCounted('employees'),
        ];
    }
}

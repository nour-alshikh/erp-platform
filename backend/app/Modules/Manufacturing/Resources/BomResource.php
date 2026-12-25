<?php

namespace App\Modules\Manufacturing\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BomResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'            => $this->id,
            'product'       => $this->product?->only(['id', 'name', 'sku', 'unit_of_measure', 'selling_price']),
            'qty'           => $this->qty,
            'labour_cost'   => $this->labour_cost,
            'notes'         => $this->notes,
            // Estimates, by the stock of today.
            'material_cost' => $this->material_cost,
            'unit_cost'     => (int) round(($this->material_cost + $this->labour_cost) / $this->qty),
            'can_make'      => $this->can_make,
            'lines'         => $this->lines->map(fn ($line) => [
                'product'   => $line->product?->only(['id', 'name', 'sku', 'unit_of_measure']),
                'qty'       => $line->qty,
                'unit_cost' => $line->unit_cost,
                'available' => $line->available,
            ]),
        ];
    }
}

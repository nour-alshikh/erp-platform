<?php

namespace App\Modules\Manufacturing\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ManufacturingOrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'               => $this->id,
            'number'           => $this->number,
            'product'          => $this->product?->only(['id', 'name', 'sku', 'unit_of_measure']),
            'warehouse'        => $this->warehouse?->only(['id', 'name']),
            'qty'              => $this->qty,
            'date'             => $this->date->toDateString(),
            'status'           => $this->status,
            'reserve_materials' => $this->reserve_materials,
            'labour_cost'      => $this->labour_cost,
            'notes'            => $this->notes,
            'done_on'          => $this->done_on?->toDateString(),
            'produced_qty'     => $this->produced_qty,
            'material_cost'    => $this->material_cost,
            'total_cost'       => $this->total_cost,
            'unit_cost'        => $this->produced_qty ? (int) round($this->total_cost / $this->produced_qty) : null,
            'journal_entry_id' => $this->journal_entry_id,
            'lines'            => $this->whenLoaded('lines', fn () => $this->lines->map(fn ($line) => [
                'id'        => $line->id,
                'product'   => $line->product?->only(['id', 'name', 'sku', 'unit_of_measure']),
                'qty'       => $line->qty,
                'used_qty'  => $line->used_qty,
                'cost'      => $line->cost,
                // Only while it is planned: what the warehouse has, and how much of it this order may use.
                'on_hand'   => $line->on_hand,
                'available' => $line->available,
            ])),
        ];
    }
}

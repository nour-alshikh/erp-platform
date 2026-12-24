<?php

namespace App\Modules\Settings\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ActivityLogResource extends JsonResource
{
    /** Fields that hold cents, whatever the record is. */
    private const MONEY = [
        'subtotal', 'discount', 'tax', 'total', 'amount', 'paid_amount', 'credited_amount', 'applied_amount',
        'credit_limit', 'cost_price', 'selling_price', 'cost_per_unit', 'base_salary', 'opening_float', 'actual_cash',
        'opening_balance', 'closing_balance',
    ];

    public function toArray(Request $request): array
    {
        return [
            'id'           => $this->id,
            'event'        => $this->event,
            'subject_type' => $this->subject_type,
            'subject_id'   => $this->subject_id,
            'label'        => $this->label,
            'user'         => $this->user?->only(['id', 'name']),
            'created_at'   => $this->created_at->toIso8601String(),
            'changes'      => $this->changes(),
        ];
    }

    private function changes(): array
    {
        $fields = array_unique([...array_keys($this->old ?? []), ...array_keys($this->new ?? [])]);

        return array_map(fn (string $field) => [
            'field' => $field,
            'money' => in_array($field, self::MONEY, true),
            'old'   => $this->old[$field] ?? null,
            'new'   => $this->new[$field] ?? null,
        ], array_values($fields));
    }
}

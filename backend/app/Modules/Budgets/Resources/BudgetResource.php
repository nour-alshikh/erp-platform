<?php

namespace App\Modules\Budgets\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BudgetResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'         => $this->id,
            'year_start' => $this->year_start->toDateString(),
            'year'       => $this->yearName(),
            'months'     => $this->months(),
            'branch'     => $this->branch ? ['id' => $this->branch->id, 'name' => $this->branch->name] : null,
            'revenue'    => $this->revenue,
            'expenses'   => $this->expenses,
            'profit'     => $this->revenue - $this->expenses,
            'lines'      => $this->whenLoaded('lines', fn () => collect($this->amounts())
                ->map(fn (array $amounts, int $account) => ['account_id' => $account, 'amounts' => $amounts])->values()),
        ];
    }
}

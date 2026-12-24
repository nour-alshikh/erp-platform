<?php

namespace App\Modules\Accounting\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BankStatementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'              => $this->id,
            'bank_account_id' => $this->bank_account_id,
            'from_date'       => $this->from_date->toDateString(),
            'to_date'         => $this->to_date->toDateString(),
            'opening_balance' => $this->opening_balance,
            'closing_balance' => $this->closing_balance,
            'status'          => $this->status,
            'file_name'       => $this->file_name,
            'lines_count'     => $this->whenCounted('lines'),
            'unmatched_count' => $this->whenHas('unmatched_count'),
        ];
    }
}

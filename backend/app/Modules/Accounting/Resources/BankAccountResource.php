<?php

namespace App\Modules\Accounting\Resources;

use App\Helpers\BuiltinText;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BankAccountResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'              => $this->id,
            'account_id'      => $this->account_id,
            'code'            => $this->account->code,
            'name'            => BuiltinText::translate($this->account->name),
            'is_active'       => $this->account->is_active,
            'bank_name'       => $this->bank_name,
            'account_number'  => $this->account_number,
            'iban'            => $this->iban,
            'balance'         => (int) $this->balance,
            'unmatched_lines' => (int) $this->unmatched_lines,
            'reconciled_to'   => $this->reconciled_to?->toDateString(),
            // The next statement starts after this one, with its closing balance.
            'last_statement'  => $this->last_statement ? [
                'to_date'         => $this->last_statement->to_date->toDateString(),
                'closing_balance' => $this->last_statement->closing_balance,
            ] : null,
        ];
    }
}

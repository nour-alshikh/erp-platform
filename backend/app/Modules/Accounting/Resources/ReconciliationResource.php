<?php

namespace App\Modules\Accounting\Resources;

use App\Helpers\BuiltinText;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** A bank statement next to our books. */
class ReconciliationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $statement = $this['statement'];

        return (new BankStatementResource($statement))->resolve($request) + [
            'account' => [
                'id'   => $statement->bankAccount->account_id,
                'code' => $statement->bankAccount->account->code,
                'name' => BuiltinText::translate($statement->bankAccount->account->name),
            ],
            'is_last'         => $this['is_last'],
            'book_balance'    => $this['book_balance'],
            'outstanding_in'  => $this['outstanding_in'],
            'outstanding_out' => $this['outstanding_out'],
            'unmatched_bank'  => $this['unmatched_bank'],
            'bank_lines'      => $this['bank_lines']->map(fn ($line) => [
                'id'          => $line->id,
                'match_id'    => $line->bank_match_id,
                'date'        => $line->date->toDateString(),
                'description' => $line->is_opening ? __('Balance before the first statement') : $line->description,
                'reference'   => $line->reference,
                'amount'      => $line->amount,
                'is_opening'  => $line->is_opening,
            ])->values(),
            'book_lines'      => $this['book_lines']->map(fn ($line) => [
                'id'          => $line->id,
                'match_id'    => $line->bank_match_id,
                'on_later'    => in_array($line->id, $this['later_ids'], true),
                'entry_id'    => $line->entry_id,
                'date'        => $line->date,
                'description' => BuiltinText::translate($line->description),
                'reference'   => $line->voucher_reference ? "{$line->reference} · {$line->voucher_reference}" : $line->reference,
                'amount'      => (int) $line->amount,
            ])->values(),
        ];
    }
}

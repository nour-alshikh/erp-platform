<?php

namespace App\Modules\Accounting\Resources;

use App\Helpers\BuiltinText;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class JournalLineResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'account_id'  => $this->account_id,
            'account'     => $this->whenLoaded('account', fn () => [
                'id'   => $this->account->id,
                'code' => $this->account->code,
                'name' => BuiltinText::translate($this->account->name),
                'type' => $this->account->type,
            ]),
            'branch'      => $this->whenLoaded('branch', fn () => $this->branch?->only(['id', 'name'])),
            'debit'       => $this->debit,
            'credit'      => $this->credit,
            'description' => BuiltinText::translate($this->description),
        ];
    }
}

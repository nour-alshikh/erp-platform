<?php

namespace App\Modules\Accounting\Resources;

use App\Helpers\BuiltinText;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class JournalEntryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'           => $this->id,
            'date'         => $this->date?->toDateString(),
            'reference'    => $this->reference,
            'description'  => BuiltinText::translate($this->description),
            'type'         => $this->type,
            'source'       => $this->source_type ? ['type' => $this->source_type, 'id' => $this->source_id] : null,
            'status'       => $this->status,
            'total_debit'  => $this->totalDebit,
            'total_credit' => $this->totalCredit,
            'lines'        => $this->whenLoaded(
                'lines',
                fn () => JournalLineResource::collection($this->lines)
            ),
        ];
    }
}

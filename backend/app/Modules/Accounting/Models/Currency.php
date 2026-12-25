<?php

namespace App\Modules\Accounting\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;

/** `exchange_rate` is how much of the company's currency one unit is worth today. */
class Currency extends BaseModel
{
    use LogsActivity;

    protected $fillable = ['company_id', 'code', 'name', 'exchange_rate', 'is_base'];

    protected function casts(): array
    {
        return [
            'exchange_rate' => 'decimal:6',
            'is_base'       => 'boolean',
        ];
    }

    public function activityLabel(): string
    {
        return $this->code;
    }
}

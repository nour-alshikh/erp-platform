<?php

namespace App\Modules\Settings\Resources;

use App\Modules\Settings\Services\CompanyService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CompanyResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                      => $this->id,
            'name'                    => $this->name,
            'address'                 => $this->address,
            'tax_number'              => $this->tax_number,
            'currency'                => $this->currency,
            'tax_rate'                => $this->tax_rate,
            'fiscal_year_start_month' => $this->fiscal_year_start_month,
            'fiscal_year_start'       => $this->fiscalYearStart(now()->toDateString()),
            'logo'                    => CompanyService::logoData($this->resource),
        ];
    }
}

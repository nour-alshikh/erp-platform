<?php

namespace App\Modules\HR\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** The payroll part of the company settings. */
class PayrollSettingsResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return $this->resource->only([
            'social_insurance_rate', 'payroll_tax_rate', 'deduct_absences', 'working_days_per_month',
        ]);
    }
}

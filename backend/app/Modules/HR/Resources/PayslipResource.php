<?php

namespace App\Modules\HR\Resources;

use App\Modules\Settings\Services\CompanyService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PayslipResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        ['run' => $run, 'employee' => $employee, 'company' => $company, 'items' => $items] = $this->resource;
        $earnings   = (int) $items->where('type', 'earning')->sum('amount');
        $deductions = (int) $items->where('type', 'deduction')->sum('amount');

        return [
            'month'      => $run->month,
            'year'       => $run->year,
            'status'     => $run->status,
            'paid_from'  => $run->paid_from,
            'employee'   => [
                'id'          => $employee->id,
                'name'        => $employee->name,
                'national_id' => $employee->national_id,
                'department'  => $employee->department?->name,
                'position'    => $employee->position?->name,
            ],
            'items'      => PayrollItemResource::collection($items),
            'earnings'   => $earnings,
            'deductions' => $deductions,
            'net'        => $earnings - $deductions,
            'company'    => [
                'name'     => $company->name,
                'address'  => $company->address,
                'currency' => $company->currency,
                'logo'     => CompanyService::logoData($company),
            ],
        ];
    }
}

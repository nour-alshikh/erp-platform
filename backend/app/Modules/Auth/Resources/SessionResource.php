<?php

namespace App\Modules\Auth\Resources;

use App\Models\Company;
use App\Modules\Auth\Services\AccessService;
use Illuminate\Http\Request;

/** The signed-in user, with the company being worked in and the others that can be opened. */
class SessionResource extends UserResource
{
    public function toArray(Request $request): array
    {
        return parent::toArray($request) + [
            'company_id' => $this->company_id,
            'companies'  => app(AccessService::class)->companies($this->resource)
                ->map(fn (Company $company) => $company->only(['id', 'name']))->values(),
        ];
    }
}

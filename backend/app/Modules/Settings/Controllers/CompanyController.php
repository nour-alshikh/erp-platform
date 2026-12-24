<?php

namespace App\Modules\Settings\Controllers;

use App\Base\BaseController;
use App\Modules\Settings\Requests\UpdateCompanyRequest;
use App\Modules\Settings\Requests\UploadLogoRequest;
use App\Modules\Settings\Resources\CompanyResource;
use App\Modules\Settings\Services\CompanyService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CompanyController extends BaseController
{
    public function __construct(private readonly CompanyService $service) {}

    public function show(Request $request): JsonResponse
    {
        return $this->success(new CompanyResource($this->service->get($request->user()->company_id)));
    }

    public function update(UpdateCompanyRequest $request): JsonResponse
    {
        return $this->success(new CompanyResource($this->service->update($request->user()->company_id, $request->validated())));
    }

    public function storeLogo(UploadLogoRequest $request): JsonResponse
    {
        return $this->success(new CompanyResource($this->service->setLogo($request->user()->company_id, $request->file('logo'))));
    }

    public function destroyLogo(Request $request): JsonResponse
    {
        return $this->success(new CompanyResource($this->service->removeLogo($request->user()->company_id)));
    }
}

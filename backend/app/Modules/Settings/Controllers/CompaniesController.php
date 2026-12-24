<?php

namespace App\Modules\Settings\Controllers;

use App\Base\BaseController;
use App\Modules\Settings\Requests\CompanyStatusRequest;
use App\Modules\Settings\Requests\StoreCompanyRequest;
use App\Modules\Settings\Resources\CompanySummaryResource;
use App\Modules\Settings\Services\CompanyService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** All the companies of the user. The settings of the one being worked in are in CompanyController. */
class CompaniesController extends BaseController
{
    public function __construct(private readonly CompanyService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->success(CompanySummaryResource::collection($this->service->managedBy($request->user())));
    }

    public function store(StoreCompanyRequest $request): JsonResponse
    {
        return $this->created(new CompanySummaryResource($this->service->create($request->validated(), $request->user())));
    }

    public function setStatus(CompanyStatusRequest $request, int $id): JsonResponse
    {
        return $this->success(new CompanySummaryResource($this->service->setActive($id, $request->boolean('is_active'), $request->user())));
    }
}

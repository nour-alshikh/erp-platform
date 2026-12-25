<?php

namespace App\Modules\CRM\Controllers;

use App\Base\BaseController;
use App\Modules\CRM\Requests\ConvertLeadRequest;
use App\Modules\CRM\Requests\LeadStatusRequest;
use App\Modules\CRM\Requests\SaveLeadRequest;
use App\Modules\CRM\Resources\LeadResource;
use App\Modules\CRM\Services\LeadService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LeadController extends BaseController
{
    public function __construct(private readonly LeadService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(LeadResource::class, $this->service->list($request->query()));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success(new LeadResource($this->service->get($id)));
    }

    public function store(SaveLeadRequest $request): JsonResponse
    {
        return $this->created(new LeadResource($this->service->create($request->validated())));
    }

    public function update(SaveLeadRequest $request, int $id): JsonResponse
    {
        return $this->success(new LeadResource($this->service->update($id, $request->validated())));
    }

    public function status(LeadStatusRequest $request, int $id): JsonResponse
    {
        return $this->success(new LeadResource($this->service->setStatus($id, $request->validated('status'))));
    }

    public function convert(ConvertLeadRequest $request, int $id): JsonResponse
    {
        return $this->success(new LeadResource($this->service->convert($id, $request->validated('customer_id'), $request->user()->company_id)));
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->delete($id);

        return $this->noContent();
    }
}

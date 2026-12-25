<?php

namespace App\Modules\Assets\Controllers;

use App\Base\BaseController;
use App\Modules\Assets\Requests\RecordDepreciationRequest;
use App\Modules\Assets\Resources\DepreciationRunResource;
use App\Modules\Assets\Services\DepreciationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DepreciationController extends BaseController
{
    public function __construct(private readonly DepreciationService $service) {}

    public function summary(): JsonResponse
    {
        return $this->success($this->service->summary());
    }

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(DepreciationRunResource::class, $this->service->list($request->query()));
    }

    public function store(RecordDepreciationRequest $request): JsonResponse
    {
        return $this->created($this->service->record($request->validated('through'), $request->user()->company_id));
    }

    public function cancel(Request $request, int $id): JsonResponse
    {
        return $this->success($this->service->cancel($id, $request->user()->company_id));
    }
}

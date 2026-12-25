<?php

namespace App\Modules\Manufacturing\Controllers;

use App\Base\BaseController;
use App\Modules\Manufacturing\Requests\FinishOrderRequest;
use App\Modules\Manufacturing\Requests\SaveOrderRequest;
use App\Modules\Manufacturing\Requests\StoreOrderRequest;
use App\Modules\Manufacturing\Resources\ManufacturingOrderResource;
use App\Modules\Manufacturing\Services\ManufacturingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ManufacturingOrderController extends BaseController
{
    public function __construct(private readonly ManufacturingService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(ManufacturingOrderResource::class, $this->service->list($request->query()));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success(new ManufacturingOrderResource($this->service->get($id)));
    }

    public function store(StoreOrderRequest $request): JsonResponse
    {
        return $this->created(new ManufacturingOrderResource($this->service->create($request->validated(), $request->user()->company_id)));
    }

    public function update(SaveOrderRequest $request, int $id): JsonResponse
    {
        return $this->success(new ManufacturingOrderResource($this->service->update($id, $request->validated())));
    }

    public function finish(FinishOrderRequest $request, int $id): JsonResponse
    {
        return $this->success(new ManufacturingOrderResource($this->service->finish($id, $request->validated())));
    }

    public function undo(int $id): JsonResponse
    {
        return $this->success(new ManufacturingOrderResource($this->service->undo($id)));
    }

    public function cancel(int $id): JsonResponse
    {
        return $this->success(new ManufacturingOrderResource($this->service->cancel($id)));
    }
}

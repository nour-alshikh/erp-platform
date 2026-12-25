<?php

namespace App\Modules\Manufacturing\Controllers;

use App\Base\BaseController;
use App\Modules\Manufacturing\Requests\SaveBomRequest;
use App\Modules\Manufacturing\Requests\StoreBomRequest;
use App\Modules\Manufacturing\Resources\BomResource;
use App\Modules\Manufacturing\Services\BomService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BomController extends BaseController
{
    public function __construct(private readonly BomService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(BomResource::class, $this->service->list($request->query()));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success(new BomResource($this->service->get($id)));
    }

    public function store(StoreBomRequest $request): JsonResponse
    {
        return $this->created(new BomResource($this->service->create($request->validated(), $request->user()->company_id)));
    }

    public function update(SaveBomRequest $request, int $id): JsonResponse
    {
        return $this->success(new BomResource($this->service->update($id, $request->validated())));
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->delete($id);

        return $this->noContent();
    }
}

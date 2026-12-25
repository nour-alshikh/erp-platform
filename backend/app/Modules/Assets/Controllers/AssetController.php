<?php

namespace App\Modules\Assets\Controllers;

use App\Base\BaseController;
use App\Modules\Assets\Requests\DisposeAssetRequest;
use App\Modules\Assets\Requests\SaveAssetRequest;
use App\Modules\Assets\Requests\StoreAssetRequest;
use App\Modules\Assets\Resources\FixedAssetResource;
use App\Modules\Assets\Services\AssetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssetController extends BaseController
{
    public function __construct(private readonly AssetService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(FixedAssetResource::class, $this->service->list($request->query()));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success(new FixedAssetResource($this->service->get($id)));
    }

    public function store(StoreAssetRequest $request): JsonResponse
    {
        return $this->created(new FixedAssetResource($this->service->create($request->validated(), $request->user()->company_id)));
    }

    public function update(SaveAssetRequest $request, int $id): JsonResponse
    {
        return $this->success(new FixedAssetResource($this->service->update($id, $request->validated())));
    }

    public function dispose(DisposeAssetRequest $request, int $id): JsonResponse
    {
        return $this->success(new FixedAssetResource($this->service->dispose($id, $request->validated())));
    }

    public function undoDisposal(int $id): JsonResponse
    {
        return $this->success(new FixedAssetResource($this->service->undoDisposal($id)));
    }

    public function cancel(int $id): JsonResponse
    {
        return $this->success(new FixedAssetResource($this->service->cancel($id)));
    }
}

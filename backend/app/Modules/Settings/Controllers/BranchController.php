<?php

namespace App\Modules\Settings\Controllers;

use App\Base\BaseController;
use App\Modules\Settings\Requests\SaveBranchRequest;
use App\Modules\Settings\Resources\BranchResource;
use App\Modules\Settings\Services\BranchService;
use Illuminate\Http\JsonResponse;

class BranchController extends BaseController
{
    public function __construct(private readonly BranchService $service) {}

    public function index(): JsonResponse
    {
        return $this->success(BranchResource::collection($this->service->list()));
    }

    public function store(SaveBranchRequest $request): JsonResponse
    {
        return $this->created(new BranchResource($this->service->create($request->validated(), $request->user()->company_id)));
    }

    public function update(SaveBranchRequest $request, int $id): JsonResponse
    {
        return $this->success(new BranchResource($this->service->update($id, $request->validated())));
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->delete($id);

        return $this->noContent();
    }
}

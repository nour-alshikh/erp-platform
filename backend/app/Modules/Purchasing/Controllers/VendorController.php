<?php

namespace App\Modules\Purchasing\Controllers;

use App\Base\BaseController;
use App\Modules\Accounting\Requests\StatementRequest;
use App\Modules\Purchasing\Requests\StoreVendorRequest;
use App\Modules\Purchasing\Requests\UpdateVendorRequest;
use App\Modules\Purchasing\Resources\VendorResource;
use App\Modules\Purchasing\Services\PurchasingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VendorController extends BaseController
{
    public function __construct(private readonly PurchasingService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(VendorResource::class, $this->service->listVendors($request->query()));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success(new VendorResource($this->service->getVendor($id)));
    }

    public function store(StoreVendorRequest $request): JsonResponse
    {
        $data = array_merge($request->validated(), ['company_id' => $request->user()->company_id]);
        return $this->created(new VendorResource($this->service->createVendor($data)));
    }

    public function update(UpdateVendorRequest $request, int $id): JsonResponse
    {
        return $this->success(new VendorResource($this->service->updateVendor($id, $request->validated())));
    }

    public function statement(StatementRequest $request, int $id): JsonResponse
    {
        return $this->success($this->service->vendorStatement($id, $request->validated('from'), $request->validated('to')));
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->deleteVendor($id);
        return $this->noContent();
    }
}

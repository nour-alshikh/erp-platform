<?php

namespace App\Modules\Purchasing\Controllers;

use App\Base\BaseController;
use App\Modules\Purchasing\Requests\StorePaymentMadeRequest;
use App\Modules\Accounting\Resources\VoucherResource;
use App\Modules\Purchasing\Resources\VendorBillResource;
use App\Modules\Purchasing\Services\PurchasingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VendorBillController extends BaseController
{
    public function __construct(private readonly PurchasingService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(VendorBillResource::class, $this->service->listBills($request->query()));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success(new VendorBillResource($this->service->getBill($id)));
    }

    public function pay(StorePaymentMadeRequest $request): JsonResponse
    {
        $payment = $this->service->payBill($request->validated(), $request->user()->company_id);
        return $this->created(new VoucherResource($payment));
    }
}

<?php

namespace App\Modules\POS\Controllers;

use App\Base\BaseController;
use App\Modules\POS\Requests\StorePosReturnRequest;
use App\Modules\POS\Resources\PosReturnResource;
use App\Modules\POS\Resources\PosTransactionResource;
use App\Modules\POS\Services\PosReturnService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PosReturnController extends BaseController
{
    public function __construct(private readonly PosReturnService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->success(PosReturnResource::collection($this->service->forSession($request->integer('session_id'))));
    }

    /** The receipt a customer brings back, found by its printed number. */
    public function receipt(string $number): JsonResponse
    {
        return $this->success(new PosTransactionResource($this->service->findReceipt($number)));
    }

    public function store(StorePosReturnRequest $request): JsonResponse
    {
        $return = $this->service->create($request->validated(), $request->user()->id, $request->user()->company_id);
        return $this->created(new PosReturnResource($return));
    }

    public function cancel(int $id): JsonResponse
    {
        return $this->success(new PosReturnResource($this->service->cancel($id)));
    }
}

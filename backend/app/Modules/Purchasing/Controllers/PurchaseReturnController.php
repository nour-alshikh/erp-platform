<?php

namespace App\Modules\Purchasing\Controllers;

use App\Modules\Accounting\Controllers\ReturnNoteController;
use App\Modules\Accounting\Resources\ReturnNoteResource;
use App\Modules\Purchasing\Requests\StorePurchaseReturnRequest;
use App\Modules\Purchasing\Services\PurchaseReturnService;
use Illuminate\Http\JsonResponse;

class PurchaseReturnController extends ReturnNoteController
{
    protected const TYPE = 'debit';

    public function store(StorePurchaseReturnRequest $request, PurchaseReturnService $service): JsonResponse
    {
        return $this->created(new ReturnNoteResource($service->create($request->validated(), $request->user()->company_id)));
    }

    public function cancel(int $id, PurchaseReturnService $service): JsonResponse
    {
        return $this->success(new ReturnNoteResource($service->cancel($id)));
    }
}

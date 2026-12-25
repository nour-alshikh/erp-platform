<?php

namespace App\Modules\Sales\Controllers;

use App\Modules\Accounting\Controllers\ReturnNoteController;
use App\Modules\Accounting\Resources\ReturnNoteResource;
use App\Modules\Sales\Requests\StoreSalesReturnRequest;
use App\Modules\Sales\Services\SalesReturnService;
use Illuminate\Http\JsonResponse;

class SalesReturnController extends ReturnNoteController
{
    protected const TYPE = 'credit';

    public function store(StoreSalesReturnRequest $request, SalesReturnService $service): JsonResponse
    {
        return $this->created(new ReturnNoteResource($service->create($request->validated(), $request->user()->company_id)));
    }

    public function cancel(int $id, SalesReturnService $service): JsonResponse
    {
        return $this->success(new ReturnNoteResource($service->cancel($id)));
    }
}

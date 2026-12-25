<?php

namespace App\Modules\Accounting\Controllers;

use App\Base\BaseController;
use App\Modules\Accounting\Requests\SaveCurrencyRequest;
use App\Modules\Accounting\Resources\CurrencyResource;
use App\Modules\Accounting\Services\CurrencyService;
use Illuminate\Http\JsonResponse;

class CurrencyController extends BaseController
{
    public function __construct(private readonly CurrencyService $service) {}

    public function index(): JsonResponse
    {
        return $this->success(CurrencyResource::collection($this->service->list()));
    }

    public function store(SaveCurrencyRequest $request): JsonResponse
    {
        return $this->created(new CurrencyResource($this->service->create($request->validated(), $request->user()->company_id)));
    }

    public function update(SaveCurrencyRequest $request, int $id): JsonResponse
    {
        return $this->success(new CurrencyResource($this->service->update($id, $request->validated())));
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->delete($id);

        return $this->noContent();
    }
}

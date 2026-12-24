<?php

namespace App\Modules\Accounting\Controllers;

use App\Base\BaseController;
use App\Modules\Accounting\Requests\StoreOpeningBalancesRequest;
use App\Modules\Accounting\Resources\OpeningBalanceChoicesResource;
use App\Modules\Accounting\Resources\OpeningBalanceResource;
use App\Modules\Accounting\Services\OpeningBalanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OpeningBalanceController extends BaseController
{
    public function __construct(private readonly OpeningBalanceService $service) {}

    public function show(Request $request): JsonResponse
    {
        return $this->success(new OpeningBalanceResource($this->service->status($request->user()->company_id)));
    }

    public function choices(): JsonResponse
    {
        return $this->success(new OpeningBalanceChoicesResource($this->service->choices()));
    }

    public function store(StoreOpeningBalancesRequest $request): JsonResponse
    {
        return $this->created(new OpeningBalanceResource(
            $this->service->save($request->validated(), $request->user()->company_id)
        ));
    }
}

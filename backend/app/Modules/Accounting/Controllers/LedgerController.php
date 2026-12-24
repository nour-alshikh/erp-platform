<?php

namespace App\Modules\Accounting\Controllers;

use App\Base\BaseController;
use App\Modules\Accounting\Requests\StatementRequest;
use App\Modules\Accounting\Services\StatementService;
use Illuminate\Http\JsonResponse;

class LedgerController extends BaseController
{
    public function __construct(private readonly StatementService $service) {}

    public function show(StatementRequest $request): JsonResponse
    {
        return $this->success($this->service->ledger(
            (int) $request->validated('account_id'), $request->validated('from'), $request->validated('to'),
        ));
    }
}

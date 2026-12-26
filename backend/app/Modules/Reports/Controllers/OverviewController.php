<?php

namespace App\Modules\Reports\Controllers;

use App\Base\BaseController;
use App\Modules\Reports\Services\OverviewService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OverviewController extends BaseController
{
    public function __construct(private readonly OverviewService $service) {}

    public function show(Request $request, string $module): JsonResponse
    {
        return $this->success($this->service->of($module, $request->user()));
    }
}

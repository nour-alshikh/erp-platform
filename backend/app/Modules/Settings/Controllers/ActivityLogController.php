<?php

namespace App\Modules\Settings\Controllers;

use App\Base\BaseController;
use App\Modules\Settings\Resources\ActivityLogResource;
use App\Modules\Settings\Services\ActivityLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ActivityLogController extends BaseController
{
    public function __construct(private readonly ActivityLogService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(ActivityLogResource::class, $this->service->list($request->query()));
    }
}

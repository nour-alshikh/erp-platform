<?php

namespace App\Modules\Notifications\Controllers;

use App\Base\BaseController;
use App\Modules\Notifications\Requests\ReadNotificationsRequest;
use App\Modules\Notifications\Resources\NotificationResource;
use App\Modules\Notifications\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends BaseController
{
    public function __construct(private readonly NotificationService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->success(NotificationResource::collection($this->service->forUser($request->user())));
    }

    public function read(ReadNotificationsRequest $request): JsonResponse
    {
        $this->service->markRead($request->user(), $request->validated('keys'));

        return $this->noContent();
    }
}

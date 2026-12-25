<?php

namespace App\Modules\CRM\Controllers;

use App\Base\BaseController;
use App\Modules\CRM\Requests\FinishFollowUpRequest;
use App\Modules\CRM\Requests\SaveFollowUpRequest;
use App\Modules\CRM\Requests\StoreFollowUpRequest;
use App\Modules\CRM\Resources\FollowUpResource;
use App\Modules\CRM\Services\FollowUpService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FollowUpController extends BaseController
{
    public function __construct(private readonly FollowUpService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(FollowUpResource::class, $this->service->list($request->query()));
    }

    public function store(StoreFollowUpRequest $request): JsonResponse
    {
        return $this->created(new FollowUpResource($this->service->create($request->validated())));
    }

    public function update(SaveFollowUpRequest $request, int $id): JsonResponse
    {
        return $this->success(new FollowUpResource($this->service->update($id, $request->validated())));
    }

    public function finish(FinishFollowUpRequest $request, int $id): JsonResponse
    {
        return $this->success(new FollowUpResource($this->service->finish($id, $request->validated('result'), $request->validated('next'))));
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->delete($id);

        return $this->noContent();
    }
}

<?php

namespace App\Modules\CRM\Controllers;

use App\Base\BaseController;
use App\Modules\Auth\Repositories\Interfaces\UserRepositoryInterface;
use App\Modules\CRM\Requests\OpportunityStageRequest;
use App\Modules\CRM\Requests\SaveOpportunityRequest;
use App\Modules\CRM\Requests\StoreOpportunityRequest;
use App\Modules\CRM\Resources\OpportunityResource;
use App\Modules\CRM\Services\OpportunityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OpportunityController extends BaseController
{
    public function __construct(private readonly OpportunityService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(OpportunityResource::class, $this->service->list($request->query()));
    }

    public function summary(Request $request): JsonResponse
    {
        return $this->success($this->service->summary($request->integer('assigned_to') ?: null));
    }

    /** Names only, to choose who follows up. */
    public function users(Request $request, UserRepositoryInterface $users): JsonResponse
    {
        return $this->success($users->allForCompany($request->user()->company_id)->where('is_active', true)->map->only(['id', 'name'])->values());
    }

    public function show(int $id): JsonResponse
    {
        return $this->success(new OpportunityResource($this->service->get($id)));
    }

    public function store(StoreOpportunityRequest $request): JsonResponse
    {
        return $this->created(new OpportunityResource($this->service->create($request->validated())));
    }

    public function update(SaveOpportunityRequest $request, int $id): JsonResponse
    {
        return $this->success(new OpportunityResource($this->service->update($id, $request->validated())));
    }

    public function stage(OpportunityStageRequest $request, int $id): JsonResponse
    {
        return $this->success(new OpportunityResource($this->service->setStage($id, $request->validated('stage'), $request->validated('lost_reason'))));
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->delete($id);

        return $this->noContent();
    }
}

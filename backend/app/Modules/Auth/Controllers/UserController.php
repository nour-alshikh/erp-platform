<?php

namespace App\Modules\Auth\Controllers;

use App\Base\BaseController;
use App\Modules\Auth\Requests\JoinCompanyRequest;
use App\Modules\Auth\Requests\StoreUserRequest;
use App\Modules\Auth\Requests\UpdateUserRequest;
use App\Modules\Auth\Resources\UserResource;
use App\Modules\Auth\Services\UserService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserController extends BaseController
{
    public function __construct(private readonly UserService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->success(UserResource::collection($this->service->list($request->user()->company_id)));
    }

    public function show(Request $request, int $id): JsonResponse
    {
        return $this->success(new UserResource($this->service->get($id, $request->user()->company_id)));
    }

    public function store(StoreUserRequest $request): JsonResponse
    {
        return $this->created(new UserResource($this->service->create($request->validated(), $request->user())));
    }

    public function update(UpdateUserRequest $request, int $id): JsonResponse
    {
        return $this->success(new UserResource($this->service->update($id, $request->validated(), $request->user())));
    }

    public function available(Request $request): JsonResponse
    {
        return $this->success($this->service->available($request->user())->map->only(['id', 'name', 'email']));
    }

    public function join(JoinCompanyRequest $request, int $id): JsonResponse
    {
        return $this->success(new UserResource($this->service->join($id, $request->validated('roles'), $request->user())));
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $this->service->delete($id, $request->user());

        return $this->noContent();
    }
}

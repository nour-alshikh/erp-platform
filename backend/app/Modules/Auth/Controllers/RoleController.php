<?php

namespace App\Modules\Auth\Controllers;

use App\Base\BaseController;
use App\Modules\Auth\Requests\SaveRoleRequest;
use App\Modules\Auth\Resources\RoleResource;
use App\Modules\Auth\Services\RoleService;
use App\Modules\Auth\Support\Permissions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RoleController extends BaseController
{
    public function __construct(private readonly RoleService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->success(RoleResource::collection($this->service->list($request->user()->company_id)));
    }

    /** The rows and columns of the permissions table. */
    public function permissions(): JsonResponse
    {
        return $this->success(array_map(fn (array $module) => [
            'label'   => __($module['label']),
            'actions' => (object) $module['actions'],
            'extra'   => array_map(
                fn (string $name, string $label) => ['name' => $name, 'label' => __($label)],
                array_keys($module['extra']), $module['extra'],
            ),
        ], array_values(Permissions::MODULES)));
    }

    public function store(SaveRoleRequest $request): JsonResponse
    {
        return $this->created(new RoleResource($this->service->create($request->validated(), $request->user())));
    }

    public function update(SaveRoleRequest $request, int $id): JsonResponse
    {
        return $this->success(new RoleResource($this->service->update($id, $request->validated(), $request->user())));
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $this->service->delete($id, $request->user());

        return $this->noContent();
    }
}

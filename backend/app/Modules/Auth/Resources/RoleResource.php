<?php

namespace App\Modules\Auth\Resources;

use App\Modules\Auth\Support\Permissions;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RoleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'name'        => $this->name,
            'permissions' => $this->permissions->pluck('name'),
            'users_count' => $this->users_count ?? 0,
            'is_locked'   => $this->name === Permissions::SUPER_ADMIN,
        ];
    }
}

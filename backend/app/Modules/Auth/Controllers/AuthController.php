<?php

namespace App\Modules\Auth\Controllers;

use App\Base\BaseController;
use App\Models\User;
use App\Modules\Auth\Requests\ChangePasswordRequest;
use App\Modules\Auth\Requests\LoginRequest;
use App\Modules\Auth\Requests\SwitchCompanyRequest;
use App\Modules\Auth\Resources\SessionResource;
use App\Modules\Auth\Services\AccessService;
use App\Modules\Auth\Services\UserService;
use App\Modules\Auth\Support\CompanyTeams;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends BaseController
{
    public function login(LoginRequest $request, AccessService $access): JsonResponse
    {
        $user = User::where('email', $request->email)->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
            return response()->json(['message' => __('Invalid credentials.')], 401);
        }

        if (! $user->is_active) {
            return response()->json(['message' => __('Account is inactive.')], 403);
        }

        $token = $access->signIn($user);

        if (! $token) {
            return response()->json(['message' => __('You do not have access to any company. Ask your administrator.')], 403);
        }

        return $this->success([
            'token' => $token,
            'user'  => CompanyTeams::within($user->company_id, fn () => (new SessionResource($user))->resolve($request)),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return $this->noContent();
    }

    public function me(Request $request): JsonResponse
    {
        return $this->success(new SessionResource($request->user()));
    }

    public function switchCompany(SwitchCompanyRequest $request, AccessService $access): JsonResponse
    {
        return $this->success(new SessionResource($access->switchTo($request->user(), $request->validated('company_id'))));
    }

    public function changePassword(ChangePasswordRequest $request, UserService $users): JsonResponse
    {
        $user = $request->user();
        $users->changePassword($user, $request->validated('password'), $user->currentAccessToken()->id);

        return $this->noContent();
    }
}

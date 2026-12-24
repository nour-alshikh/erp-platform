<?php

namespace App\Modules\Auth\Controllers;

use App\Base\BaseController;
use App\Models\User;
use App\Modules\Auth\Requests\ChangePasswordRequest;
use App\Modules\Auth\Requests\LoginRequest;
use App\Modules\Auth\Resources\UserResource;
use App\Modules\Auth\Services\UserService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends BaseController
{
    public function login(LoginRequest $request): JsonResponse
    {
        $user = User::where('email', $request->email)->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
            return response()->json(['message' => __('Invalid credentials.')], 401);
        }

        if (! $user->is_active) {
            return response()->json(['message' => __('Account is inactive.')], 403);
        }

        $token = $user->createToken('api')->plainTextToken;

        return $this->success([
            'token' => $token,
            'user'  => new UserResource($user),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return $this->noContent();
    }

    public function me(Request $request): JsonResponse
    {
        return $this->success(new UserResource($request->user()));
    }

    public function changePassword(ChangePasswordRequest $request, UserService $users): JsonResponse
    {
        $user = $request->user();
        $users->changePassword($user, $request->validated('password'), $user->currentAccessToken()->id);

        return $this->noContent();
    }
}

<?php

namespace App\Modules\Auth\Services;

use App\Base\BaseService;
use App\Models\Company;
use App\Models\User;
use App\Modules\Auth\Repositories\Interfaces\UserRepositoryInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

/** Which company a login is working in. Everything else reads it from the user's company_id. */
class AccessService extends BaseService
{
    public function __construct(private readonly UserRepositoryInterface $users) {}

    /** @return Collection<int, Company> */
    public function companies(User $user): Collection
    {
        return $this->users->openCompanies($user);
    }

    /** Starts in the company used last. Null when the user has no company to open. */
    public function signIn(User $user): ?string
    {
        $companies = $this->companies($user);
        $company   = $companies->find($user->company_id) ?? $companies->first();

        if (! $company) {
            return null;
        }

        return DB::transaction(function () use ($user, $company) {
            $token = $user->createToken('api');
            $this->users->openCompany($user, $token->accessToken, $company->id);

            return $token->plainTextToken;
        });
    }

    public function switchTo(User $user, int $companyId): User
    {
        if (! $this->companies($user)->contains($companyId)) {
            throw ValidationException::withMessages(['company_id' => __('You cannot open this company.')]);
        }

        return DB::transaction(fn () => $this->users->openCompany($user, $user->currentAccessToken(), $companyId));
    }

    /**
     * Runs for every request that has a token, before anything reads the user. The login ends when the user
     * was removed from the company or the company was closed.
     */
    public function activate(PersonalAccessToken $token): bool
    {
        $user = $token->tokenable;

        if (! $user || ! $token->company_id || ! $this->users->canOpen($user, $token->company_id)) {
            return false;
        }
        $user->company_id = $token->company_id;
        $user->syncOriginalAttribute('company_id');

        return true;
    }
}

<?php

namespace App\Modules\Settings\Services;

use App\Base\BaseService;
use App\Models\Company;
use App\Models\User;
use App\Modules\Accounting\Repositories\StarterBooksRepository;
use App\Modules\Accounting\Services\CurrencyService;
use App\Modules\Auth\Repositories\Interfaces\UserRepositoryInterface;
use App\Modules\Auth\Support\Permissions;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class CompanyService extends BaseService
{
    public function __construct(
        private readonly CompanyRepositoryInterface $companies,
        private readonly UserRepositoryInterface $users,
        private readonly StarterBooksRepository $books,
        private readonly CurrencyService $currencies,
    ) {}

    public function get(int $id): Company
    {
        return $this->companies->findOrFail($id);
    }

    public function update(int $id, array $data): Company
    {
        return DB::transaction(function () use ($id, $data) {
            if (isset($data['currency'])) {
                $this->currencies->renameBase($data['currency']);
            }

            return $this->companies->update($this->get($id), $data);
        });
    }

    /** Companies this person may close or open again, closed ones too. */
    public function managedBy(User $user): Collection
    {
        return $this->companies->withUserCounts(array_filter(
            $this->users->companyIds($user),
            fn (int $id) => $this->users->permissionsIn($user, $id)->contains('manage-companies'),
        ));
    }

    /** Whoever adds a company manages it. It starts with the basic accounts and nothing else. */
    public function create(array $data, User $owner): Company
    {
        return DB::transaction(function () use ($data, $owner) {
            $company = $this->companies->create($data);
            $this->books->createFor($company);
            $this->users->joinCompany($owner, $company->id, [Permissions::SUPER_ADMIN]);

            return $this->companies->withUserCounts([$company->id])->first();
        });
    }

    /** Nobody can open a closed company, and whoever is working in it is signed out. Its data stays. */
    public function setActive(int $id, bool $active, User $user): Company
    {
        $company = $this->managedBy($user)->find($id) ?? throw (new ModelNotFoundException())->setModel(Company::class, $id);

        if (! $active && $company->id === $user->company_id) {
            throw ValidationException::withMessages(['is_active' => __('You are working in this company. Open another one first, then close it.')]);
        }

        return DB::transaction(function () use ($company, $active) {
            $this->companies->update($company, ['is_active' => $active]);
            if (! $active) {
                $this->companies->endLogins($company->id);
            }

            return $company;
        });
    }

    public function setLogo(int $id, UploadedFile $file): Company
    {
        return $this->replaceLogo($id, $file->store("logos/{$id}"));
    }

    public function removeLogo(int $id): Company
    {
        return $this->replaceLogo($id, null);
    }

    /**
     * The logo as a data URI. It is stored on the private disk, and an <img> tag cannot send the
     * login token, so the image travels inside the response. The upload size limit keeps it small.
     */
    public static function logoData(Company $company): ?string
    {
        if (! $company->logo_path || ! Storage::exists($company->logo_path)) {
            return null;
        }

        return 'data:'.Storage::mimeType($company->logo_path).';base64,'.base64_encode(Storage::get($company->logo_path));
    }

    private function replaceLogo(int $id, ?string $path): Company
    {
        $company = $this->get($id);
        $old     = $company->logo_path;
        $company = $this->companies->update($company, ['logo_path' => $path]);

        if ($old) {
            Storage::delete($old);
        }

        return $company;
    }
}

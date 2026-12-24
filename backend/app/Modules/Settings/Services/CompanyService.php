<?php

namespace App\Modules\Settings\Services;

use App\Base\BaseService;
use App\Models\Company;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class CompanyService extends BaseService
{
    public function __construct(private readonly CompanyRepositoryInterface $companies) {}

    public function get(int $id): Company
    {
        return $this->companies->findOrFail($id);
    }

    public function update(int $id, array $data): Company
    {
        return $this->companies->update($this->get($id), $data);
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

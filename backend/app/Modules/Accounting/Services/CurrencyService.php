<?php

namespace App\Modules\Accounting\Services;

use App\Base\BaseService;
use App\Modules\Accounting\Models\Currency;
use App\Modules\Accounting\Repositories\Interfaces\CurrencyRepositoryInterface;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Validation\ValidationException;

/** Currencies the company deals in besides its own. The books are always kept in its own. */
class CurrencyService extends BaseService
{
    public function __construct(
        private readonly CurrencyRepositoryInterface $currencies,
        private readonly CompanyRepositoryInterface $companies,
    ) {}

    public function list(): Collection
    {
        return $this->currencies->foreign();
    }

    public function create(array $data, int $companyId): Currency
    {
        if ($data['code'] === $this->companies->findOrFail($companyId)->currency) {
            throw ValidationException::withMessages(['code' => __('This is the currency of the company itself.')]);
        }

        return $this->currencies->create($data + ['company_id' => $companyId, 'is_base' => false]);
    }

    /** Documents keep the rate they were saved with. */
    public function update(int $id, array $data): Currency
    {
        return $this->currencies->update($this->currencies->findForeign($id), $data);
    }

    /** Documents hold the code and their own rate, so they stay readable and payable. */
    public function delete(int $id): void
    {
        $this->currencies->delete($this->currencies->findForeign($id));
    }

    /**
     * The currency columns of a document: null and 1 for the company's own currency, otherwise the code with
     * the given rate, or today's rate when none is given. With a rate the code may be one that was deleted
     * from the list, so old documents can still be paid.
     *
     * @return array{currency: ?string, exchange_rate: float}
     */
    public function resolve(?string $code, float|string|null $rate, int $companyId): array
    {
        if (! $code || $code === $this->companies->findOrFail($companyId)->currency) {
            return ['currency' => null, 'exchange_rate' => 1.0];
        }

        $rate ??= $this->currencies->findForeignByCode($code)?->exchange_rate
            ?? throw ValidationException::withMessages(['currency' => __('Add the currency :code and its exchange rate first.', ['code' => $code])]);

        return ['currency' => $code, 'exchange_rate' => (float) $rate];
    }

    /** The company calls its own currency by another name. */
    public function renameBase(string $code): void
    {
        if ($this->currencies->findForeignByCode($code)) {
            throw ValidationException::withMessages(['currency' => __(':code is in the list of foreign currencies. Delete it there first.', ['code' => $code])]);
        }

        $base = $this->currencies->base();
        if ($base && $base->code !== $code) {
            $this->currencies->update($base, ['code' => $code, 'name' => $code]);
        }
    }
}

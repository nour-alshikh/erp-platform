<?php

namespace App\Modules\Inventory\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Modules\Inventory\Repositories\Interfaces\ProductRepositoryInterface;
use App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface;

/** Adds VAT to document lines. Prices do not include VAT; it is added on top of each line. */
class ProductTaxService extends BaseService
{
    public function __construct(
        private readonly ProductRepositoryInterface $products,
        private readonly CompanyRepositoryInterface $companies,
    ) {}

    /**
     * Sets `tax_rate` and `tax` on lines that have a product_id and a `total` before VAT.
     * A line that already has a rate keeps it; the others use the product's rate, or the company's.
     */
    public function addTo(array $lines, int $companyId): array
    {
        $company = (float) $this->companies->findOrFail($companyId)->tax_rate;
        $rates   = $this->products->taxRates(array_column($lines, 'product_id'));

        return array_map(function (array $line) use ($rates, $company) {
            $rate = (float) ($line['tax_rate'] ?? $rates[$line['product_id']] ?? $company);

            return ['tax_rate' => $rate, 'tax' => MoneyHelper::percent($line['total'], $rate)] + $line;
        }, $lines);
    }
}

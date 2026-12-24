<?php

namespace App\Modules\Accounting\Repositories\Interfaces;

use Illuminate\Support\Collection;

interface OpeningBalanceRepositoryInterface
{
    public function customers(): Collection;
    public function vendors(): Collection;
    public function products(): Collection;
    public function warehouses(): Collection;

    /** @param array{party_id: int, number: string, date: string, due_date: ?string, amount: int} $data */
    public function addInvoice(int $companyId, array $data): void;
    public function addBill(int $companyId, array $data): void;

    /** @param array{product_id: int, warehouse_id: int, qty: int, unit_cost: int} $data */
    public function addStock(int $companyId, string $date, array $data): void;
}

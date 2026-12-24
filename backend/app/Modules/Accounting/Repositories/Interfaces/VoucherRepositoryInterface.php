<?php

namespace App\Modules\Accounting\Repositories\Interfaces;

use App\Modules\Accounting\Models\Voucher;
use App\Modules\Accounting\Models\VoucherAllocation;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection as SupportCollection;

interface VoucherRepositoryInterface
{
    public function filter(array $filters, int $perPage = 15): LengthAwarePaginator;
    public function findOrFail(int $id): Voucher;
    public function lock(int $id): Voucher;
    public function create(array $data): Voucher;
    public function update(Voucher $voucher, array $data): Voucher;
    public function addAllocation(Voucher $voucher, Model $document, int $amount, ?int $journalEntryId = null): VoucherAllocation;
    public function nextNumber(string $type, string $date, int $companyId): string;
    public function parties(string $type): Collection;
    public function findParty(string $type, int $id): ?Model;
    public function changePartyBalance(Model $party, int $cents): void;
    public function lockEmployeeAdvance(int $employeeId): int;
    public function openDocuments(string $partyType, int $partyId): Collection;
    public function lockDocument(string $partyType, int $id): ?Model;
    public function changePaidAmount(Model $document, int $cents): void;
    public function changeCreditedAmount(Model $document, int $cents): void;
    public function partyBalanceBefore(string $type, int $partyId, string $date): int;
    public function partyMovements(string $type, int $partyId, string $from, string $to): SupportCollection;
}

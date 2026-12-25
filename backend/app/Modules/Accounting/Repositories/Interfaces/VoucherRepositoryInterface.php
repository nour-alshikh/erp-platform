<?php

namespace App\Modules\Accounting\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Accounting\Models\VoucherAllocation;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection as SupportCollection;

interface VoucherRepositoryInterface extends ListsRecords
{
    public function findOrFail(int $id): Voucher;
    public function lock(int $id): Voucher;
    public function create(array $data): Voucher;
    public function update(Voucher $voucher, array $data): Voucher;
    /** @param array{amount: int, base_amount: int, exchange_difference?: int} $amounts */
    public function addAllocation(Voucher $voucher, Model $document, array $amounts, ?int $journalEntryId = null): VoucherAllocation;
    public function nextNumber(string $type, string $date, int $companyId): string;
    public function parties(string $type): Collection;
    public function findParty(string $type, int $id): ?Model;
    public function changePartyBalance(Model $party, int $cents): void;
    public function lockEmployeeAdvance(int $employeeId): int;
    public function openDocuments(string $partyType, int $partyId): Collection;
    public function lockDocument(string $partyType, int $id): ?Model;
    public function changePaidAmount(Model $document, int $cents, int $base): void;
    public function changeCreditedAmount(Model $document, int $cents, int $base): void;
    public function partyBalanceBefore(string $type, int $partyId, string $date): int;
    public function partyMovements(string $type, int $partyId, string $from, string $to): SupportCollection;
}

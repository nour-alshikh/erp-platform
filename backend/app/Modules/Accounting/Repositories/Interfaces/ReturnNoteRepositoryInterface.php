<?php

namespace App\Modules\Accounting\Repositories\Interfaces;

use App\Base\ListsRecords;
use App\Modules\Accounting\Models\ReturnNote;
use Illuminate\Database\Eloquent\Model;

interface ReturnNoteRepositoryInterface extends ListsRecords
{
    public function findOfType(string $type, int $id): ReturnNote;
    public function lockOfType(string $type, int $id): ReturnNote;
    public function createWithLines(array $data, array $lines): ReturnNote;
    public function update(ReturnNote $note, array $data): ReturnNote;
    /** @param array{amount: int, base_amount: int, exchange_difference: int} $amounts */
    public function addAllocation(ReturnNote $note, Model $document, array $amounts, int $journalEntryId): void;
    public function nextNumber(string $type, string $date, int $companyId): string;
}

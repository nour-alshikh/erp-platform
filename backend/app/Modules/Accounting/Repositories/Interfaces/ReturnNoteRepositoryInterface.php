<?php

namespace App\Modules\Accounting\Repositories\Interfaces;

use App\Modules\Accounting\Models\ReturnNote;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Pagination\LengthAwarePaginator;

interface ReturnNoteRepositoryInterface
{
    public function ofType(string $type, int $perPage = 15): LengthAwarePaginator;
    public function findOfType(string $type, int $id): ReturnNote;
    public function lockOfType(string $type, int $id): ReturnNote;
    public function createWithLines(array $data, array $lines): ReturnNote;
    public function update(ReturnNote $note, array $data): ReturnNote;
    public function addAllocation(ReturnNote $note, Model $document, int $amount, int $journalEntryId): void;
    public function nextNumber(string $type, string $date, int $companyId): string;
}

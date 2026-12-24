<?php

namespace App\Modules\Documents\Repositories\Interfaces;

use App\Modules\Documents\Models\DocumentFile;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

interface DocumentFileRepositoryInterface
{
    public function create(array $data): DocumentFile;
    public function find(int $id): ?DocumentFile;
    public function findForUser(int $id, int $userId): DocumentFile;
    public function update(Model $file, array $data): DocumentFile;
    /** Files of every company made before the time. */
    public function madeBefore(\DateTimeInterface $time, int $limit): Collection;
    public function forget(DocumentFile $file): void;
    /** The document itself with all it needs to be printed. Without a login, so the company is explicit. */
    public function source(DocumentFile $file): Model;
    /** @return Collection<int, \App\Modules\HR\Models\PayrollItem> */
    public function payslipItems(DocumentFile $file): Collection;
}

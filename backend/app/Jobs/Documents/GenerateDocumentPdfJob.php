<?php

namespace App\Jobs\Documents;

use App\Modules\Documents\Services\DocumentService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class GenerateDocumentPdfJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public int $timeout = 60;

    public function __construct(private readonly int $fileId)
    {
        $this->afterCommit();
    }

    public function handle(DocumentService $documents): void
    {
        $documents->generate($this->fileId);
    }

    /** The user is waiting for the file, so tell them instead of leaving it pending. */
    public function failed(): void
    {
        app(DocumentService::class)->markFailed($this->fileId);
    }
}

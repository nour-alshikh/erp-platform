<?php

namespace App\Modules\Documents\Services;

use App\Base\BaseService;
use App\Jobs\Documents\GenerateDocumentPdfJob;
use App\Models\User;
use App\Modules\Documents\Models\DocumentFile;
use App\Modules\Documents\Repositories\Interfaces\DocumentFileRepositoryInterface;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DocumentService extends BaseService
{
    private const KEEP_HOURS = 24;

    public function __construct(
        private readonly DocumentFileRepositoryInterface $files,
        private readonly PdfRenderer $renderer,
    ) {}

    public function request(array $data, User $user): DocumentFile
    {
        $this->deleteOldFiles();

        $file = new DocumentFile($data + [
            'company_id' => $user->company_id, 'user_id' => $user->id, 'locale' => app()->getLocale(),
        ]);
        $this->files->source($file); // 404 now, instead of a job that can only fail
        if ($file->type === 'payslip') {
            abort_if($this->files->payslipItems($file)->isEmpty(), 404);
        }

        $file = $this->files->create($file->getAttributes());
        GenerateDocumentPdfJob::dispatch($file->id);

        return $this->files->findForUser($file->id, $user->id);
    }

    public function get(int $id, int $userId): DocumentFile
    {
        return $this->files->findForUser($id, $userId);
    }

    public function download(int $id, int $userId): StreamedResponse
    {
        $file = $this->files->findForUser($id, $userId);
        abort_unless($file->status === 'ready' && Storage::exists($file->path), 404);

        return Storage::download($file->path, $file->name);
    }

    /** Runs in the queue. */
    public function generate(int $id): void
    {
        $file = $this->files->find($id);
        if (! $file) {
            return;
        }

        app()->setLocale($file->locale);
        $path     = "documents/{$file->company_id}/{$file->id}.pdf";
        $document = $this->renderer->render($file);

        Storage::put($path, $document['content']);
        $this->files->update($file, ['status' => 'ready', 'path' => $path, 'name' => $document['name']]);
    }

    public function markFailed(int $id): void
    {
        if ($file = $this->files->find($id)) {
            $this->files->update($file, ['status' => 'failed']);
        }
    }

    private function deleteOldFiles(): void
    {
        foreach ($this->files->madeBefore(now()->subHours(self::KEEP_HOURS), 50) as $old) {
            if ($old->path) {
                Storage::delete($old->path);
            }
            $this->files->forget($old);
        }
    }
}

<?php

namespace App\Modules\Reports\Controllers;

use App\Base\BaseController;
use App\Modules\Reports\Requests\ExportRequest;
use App\Modules\Reports\Services\ExportService;
use Maatwebsite\Excel\Facades\Excel;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class ExportController extends BaseController
{
    public function __construct(private readonly ExportService $service) {}

    public function show(ExportRequest $request, string $name): BinaryFileResponse
    {
        $format = $request->validated('format', 'xlsx');

        return Excel::download(
            $this->service->build($request->table(), $request->filters(), $format === 'csv'),
            "{$name}-".now()->toDateString().".{$format}",
        );
    }
}

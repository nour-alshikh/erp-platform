<?php

namespace App\Modules\Documents\Controllers;

use App\Base\BaseController;
use App\Modules\Documents\Requests\StoreDocumentRequest;
use App\Modules\Documents\Resources\DocumentFileResource;
use App\Modules\Documents\Services\DocumentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Ask for a PDF, wait until the queue has made it, then download it. */
class DocumentController extends BaseController
{
    public function __construct(private readonly DocumentService $service) {}

    public function store(StoreDocumentRequest $request): JsonResponse
    {
        return $this->created(new DocumentFileResource($this->service->request($request->validated(), $request->user())));
    }

    public function show(Request $request, int $id): JsonResponse
    {
        return $this->success(new DocumentFileResource($this->service->get($id, $request->user()->id)));
    }

    public function download(Request $request, int $id): StreamedResponse
    {
        return $this->service->download($id, $request->user()->id);
    }
}

<?php

namespace App\Modules\Accounting\Controllers;

use App\Base\BaseController;
use App\Modules\Accounting\Requests\AllocateVoucherRequest;
use App\Modules\Accounting\Requests\RefundReturnRequest;
use App\Modules\Accounting\Resources\OpenDocumentResource;
use App\Modules\Accounting\Resources\ReturnNoteResource;
use App\Modules\Accounting\Resources\VoucherResource;
use App\Modules\Accounting\Services\ReturnNoteService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** What credit notes (Sales) and debit notes (Purchasing) share. Each module adds its own store action. */
abstract class ReturnNoteController extends BaseController
{
    /** credit or debit */
    protected const TYPE = '';

    public function __construct(private readonly ReturnNoteService $notes) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(ReturnNoteResource::class, $this->notes->list(static::TYPE, $request->query()));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success(new ReturnNoteResource($this->notes->get(static::TYPE, $id)));
    }

    public function openDocuments(int $id): JsonResponse
    {
        return $this->success(OpenDocumentResource::collection($this->notes->openDocuments(static::TYPE, $id)));
    }

    public function allocate(AllocateVoucherRequest $request, int $id): JsonResponse
    {
        return $this->success(new ReturnNoteResource($this->notes->allocate(static::TYPE, $id, $request->validated())));
    }

    public function refund(RefundReturnRequest $request, int $id): JsonResponse
    {
        $voucher = $this->notes->refund(static::TYPE, $id, $request->validated(), $request->user()->company_id);
        return $this->created(new VoucherResource($voucher));
    }
}

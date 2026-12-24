<?php

namespace App\Modules\Accounting\Controllers;

use App\Base\BaseController;
use App\Modules\Accounting\Requests\AllocateVoucherRequest;
use App\Modules\Accounting\Requests\StoreVoucherRequest;
use App\Modules\Accounting\Requests\VoucherPartyRequest;
use App\Modules\Accounting\Resources\OpenDocumentResource;
use App\Modules\Accounting\Resources\PartyResource;
use App\Modules\Accounting\Resources\VoucherResource;
use App\Modules\Accounting\Services\VoucherService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VoucherController extends BaseController
{
    public function __construct(private readonly VoucherService $service) {}

    /** Returned with pagination meta so the list can page. */
    public function index(Request $request): JsonResponse
    {
        $vouchers = $this->service->list(
            $request->only(['type', 'date_from', 'date_to', 'party_type', 'party_id', 'method', 'status'])
        );
        return VoucherResource::collection($vouchers)->response();
    }

    public function show(int $id): JsonResponse
    {
        return $this->success(new VoucherResource($this->service->get($id)));
    }

    public function store(StoreVoucherRequest $request): JsonResponse
    {
        $voucher = $this->service->create($request->validated(), $request->user()->company_id);
        return $this->created(new VoucherResource($voucher));
    }

    public function allocate(AllocateVoucherRequest $request, int $id): JsonResponse
    {
        return $this->success(new VoucherResource($this->service->allocate($id, $request->validated())));
    }

    public function cancel(int $id): JsonResponse
    {
        return $this->success(new VoucherResource($this->service->cancel($id)));
    }

    public function parties(VoucherPartyRequest $request): JsonResponse
    {
        return $this->success(PartyResource::collection($this->service->parties($request->validated('type'))));
    }

    public function openDocuments(VoucherPartyRequest $request): JsonResponse
    {
        $documents = $this->service->openDocuments($request->validated('type'), (int) $request->validated('party_id'));
        return $this->success(OpenDocumentResource::collection($documents));
    }
}

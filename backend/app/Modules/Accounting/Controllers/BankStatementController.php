<?php

namespace App\Modules\Accounting\Controllers;

use App\Base\BaseController;
use App\Modules\Accounting\Requests\ImportBankStatementRequest;
use App\Modules\Accounting\Requests\MatchBankLinesRequest;
use App\Modules\Accounting\Requests\PreviewBankStatementRequest;
use App\Modules\Accounting\Requests\StoreBankVoucherRequest;
use App\Modules\Accounting\Resources\BankStatementResource;
use App\Modules\Accounting\Resources\ReconciliationResource;
use App\Modules\Accounting\Resources\VoucherResource;
use App\Modules\Accounting\Services\BankService;
use Illuminate\Http\JsonResponse;

class BankStatementController extends BaseController
{
    public function __construct(private readonly BankService $service) {}

    public function show(int $id): JsonResponse
    {
        return $this->success(new ReconciliationResource($this->service->statement($id)));
    }

    public function preview(PreviewBankStatementRequest $request): JsonResponse
    {
        return $this->success($this->service->preview($request->file('file')));
    }

    public function store(ImportBankStatementRequest $request): JsonResponse
    {
        $statement = $this->service->import($request->file('file'), $request->payload(), $request->user()->company_id);
        return $this->created(new BankStatementResource($statement));
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->delete($id);
        return $this->noContent();
    }

    public function autoMatch(int $id): JsonResponse
    {
        return $this->success(['matched' => $this->service->autoMatch($id)]);
    }

    public function match(MatchBankLinesRequest $request, int $id): JsonResponse
    {
        $this->service->match($id, $request->validated('bank_line_ids', []), $request->validated('book_line_ids', []));
        return $this->show($id);
    }

    public function unmatch(int $id): JsonResponse
    {
        return $this->show($this->service->unmatch($id)->id);
    }

    public function storeVoucher(StoreBankVoucherRequest $request, int $id): JsonResponse
    {
        $voucher = $this->service->createVoucher($id, $request->validated(), $request->user()->company_id);
        return $this->created(new VoucherResource($voucher));
    }

    public function close(int $id): JsonResponse
    {
        $this->service->close($id);
        return $this->show($id);
    }

    public function reopen(int $id): JsonResponse
    {
        $this->service->reopen($id);
        return $this->show($id);
    }
}

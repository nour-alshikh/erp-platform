<?php

namespace App\Modules\Accounting\Controllers;

use App\Base\BaseController;
use App\Modules\Accounting\Requests\StoreBankAccountRequest;
use App\Modules\Accounting\Requests\UpdateBankAccountRequest;
use App\Modules\Accounting\Resources\BankAccountResource;
use App\Modules\Accounting\Resources\BankStatementResource;
use App\Modules\Accounting\Services\BankService;
use Illuminate\Http\JsonResponse;

class BankAccountController extends BaseController
{
    public function __construct(private readonly BankService $service) {}

    public function index(): JsonResponse
    {
        return $this->success(BankAccountResource::collection($this->service->accounts()));
    }

    public function show(int $id): JsonResponse
    {
        ['account' => $account, 'statements' => $statements] = $this->service->account($id);

        return $this->success([
            'account'    => new BankAccountResource($account),
            'statements' => BankStatementResource::collection($statements),
        ]);
    }

    public function store(StoreBankAccountRequest $request): JsonResponse
    {
        $account = $this->service->createAccount($request->validated(), $request->user()->company_id);
        return $this->created(new BankAccountResource($account));
    }

    public function update(UpdateBankAccountRequest $request, int $id): JsonResponse
    {
        return $this->success(new BankAccountResource($this->service->updateAccount($id, $request->validated())));
    }
}

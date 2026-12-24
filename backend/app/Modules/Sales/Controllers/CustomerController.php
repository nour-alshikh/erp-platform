<?php

namespace App\Modules\Sales\Controllers;

use App\Base\BaseController;
use App\Modules\Accounting\Requests\StatementRequest;
use App\Modules\Sales\Requests\StoreCustomerRequest;
use App\Modules\Sales\Requests\UpdateCustomerRequest;
use App\Modules\Sales\Resources\CustomerResource;
use App\Modules\Sales\Services\SalesService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerController extends BaseController
{
    public function __construct(private readonly SalesService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(CustomerResource::class, $this->service->listCustomers($request->query()));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success(new CustomerResource($this->service->getCustomer($id)));
    }

    public function store(StoreCustomerRequest $request): JsonResponse
    {
        $customer = $this->service->createCustomer(array_merge(
            $request->validated(),
            ['company_id' => $request->user()->company_id],
        ));
        return $this->created(new CustomerResource($customer));
    }

    public function update(UpdateCustomerRequest $request, int $id): JsonResponse
    {
        return $this->success(new CustomerResource(
            $this->service->updateCustomer($id, $request->validated())
        ));
    }

    public function statement(StatementRequest $request, int $id): JsonResponse
    {
        return $this->success($this->service->customerStatement($id, $request->validated('from'), $request->validated('to')));
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->deleteCustomer($id);
        return $this->noContent();
    }
}

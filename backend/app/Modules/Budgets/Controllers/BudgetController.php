<?php

namespace App\Modules\Budgets\Controllers;

use App\Base\BaseController;
use App\Modules\Budgets\Requests\BudgetYearRequest;
use App\Modules\Budgets\Requests\CompareBudgetRequest;
use App\Modules\Budgets\Requests\SaveBudgetRequest;
use App\Modules\Budgets\Requests\StoreBudgetRequest;
use App\Modules\Budgets\Resources\BudgetResource;
use App\Modules\Budgets\Services\BudgetReportService;
use App\Modules\Budgets\Services\BudgetService;
use Illuminate\Http\JsonResponse;

class BudgetController extends BaseController
{
    public function __construct(
        private readonly BudgetService $service,
        private readonly BudgetReportService $report,
    ) {}

    public function index(): JsonResponse
    {
        return $this->success(BudgetResource::collection($this->service->list()));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success($this->service->show($id));
    }

    public function store(StoreBudgetRequest $request): JsonResponse
    {
        return $this->created($this->service->create($request->budget(), $request->user()->company_id));
    }

    public function update(SaveBudgetRequest $request, int $id): JsonResponse
    {
        return $this->success($this->service->update($id, $request->budget()));
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->delete($id);

        return $this->noContent();
    }

    public function suggestion(BudgetYearRequest $request): JsonResponse
    {
        return $this->success($this->service->suggestion($request->user()->company_id, $request->validated('year_start'), $request->validated('branch_id')));
    }

    public function compare(CompareBudgetRequest $request): JsonResponse
    {
        return $this->success($this->report->compare(
            $request->user()->company_id, $request->validated('budget_id'), $request->validated('from_month'), $request->validated('to_month'),
        ));
    }
}

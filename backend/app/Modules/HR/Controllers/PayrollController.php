<?php

namespace App\Modules\HR\Controllers;

use App\Base\BaseController;
use App\Modules\HR\Requests\ApprovePayrollRequest;
use App\Modules\HR\Requests\RunPayrollRequest;
use App\Modules\HR\Requests\StorePayrollItemRequest;
use App\Modules\HR\Requests\UpdatePayrollSettingsRequest;
use App\Modules\HR\Resources\PayrollRunResource;
use App\Modules\HR\Resources\PayrollSettingsResource;
use App\Modules\HR\Resources\PayslipResource;
use App\Modules\HR\Services\PayrollService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PayrollController extends BaseController
{
    public function __construct(private readonly PayrollService $service) {}

    public function index(Request $request): JsonResponse
    {
        return $this->paginated(PayrollRunResource::class, $this->service->list($request->query()));
    }

    public function run(RunPayrollRequest $request): JsonResponse
    {
        $run = $this->service->run(
            $request->integer('month'),
            $request->integer('year'),
            $request->user()->company_id,
        );
        return $this->created(new PayrollRunResource($run));
    }

    public function show(int $id): JsonResponse
    {
        return $this->success(new PayrollRunResource($this->service->get($id)));
    }

    /** Reads attendance, salaries, advances and rates again. What the user added stays. */
    public function recalculate(int $id): JsonResponse
    {
        return $this->success(new PayrollRunResource($this->service->recalculate($id)));
    }

    public function storeItem(StorePayrollItemRequest $request, int $id): JsonResponse
    {
        return $this->created(new PayrollRunResource($this->service->addItem($id, $request->validated())));
    }

    public function destroyItem(int $id, int $item): JsonResponse
    {
        return $this->success(new PayrollRunResource($this->service->removeItem($id, $item)));
    }

    public function approve(ApprovePayrollRequest $request, int $id): JsonResponse
    {
        return $this->success(new PayrollRunResource($this->service->approve($id, $request->validated('paid_from') ?? 'cash')));
    }

    /** Takes the approval back: the payroll is a draft again. */
    public function cancel(int $id): JsonResponse
    {
        return $this->success(new PayrollRunResource($this->service->cancel($id)));
    }

    public function payslip(int $id, int $emp): JsonResponse
    {
        return $this->success(new PayslipResource($this->service->payslip($id, $emp)));
    }

    public function settings(Request $request): JsonResponse
    {
        return $this->success(new PayrollSettingsResource($this->service->settings($request->user()->company_id)));
    }

    public function updateSettings(UpdatePayrollSettingsRequest $request): JsonResponse
    {
        return $this->success(new PayrollSettingsResource(
            $this->service->updateSettings($request->user()->company_id, $request->validated())
        ));
    }
}

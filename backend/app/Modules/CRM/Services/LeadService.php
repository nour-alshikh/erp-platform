<?php

namespace App\Modules\CRM\Services;

use App\Base\BaseService;
use App\Modules\CRM\Models\Lead;
use App\Modules\CRM\Repositories\Interfaces\FollowUpRepositoryInterface;
use App\Modules\CRM\Repositories\Interfaces\LeadRepositoryInterface;
use App\Modules\Sales\Repositories\Interfaces\CustomerRepositoryInterface;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class LeadService extends BaseService
{
    public function __construct(
        private readonly LeadRepositoryInterface $leads,
        private readonly FollowUpRepositoryInterface $followUps,
        private readonly CustomerRepositoryInterface $customers,
    ) {}

    public function list(array $filters): LengthAwarePaginator
    {
        return $this->leads->list($filters);
    }

    public function get(int $id): Lead
    {
        $lead = $this->leads->findOrFail($id);

        return $lead->setRelation('history', $this->followUps->historyOf($lead));
    }

    public function create(array $data): Lead
    {
        return $this->get($this->leads->create($data + ['assigned_to' => auth()->id()])->id);
    }

    public function update(int $id, array $data): Lead
    {
        $this->leads->update($this->leads->findOrFail($id), $data);

        return $this->get($id);
    }

    public function setStatus(int $id, string $status): Lead
    {
        return DB::transaction(function () use ($id, $status) {
            $lead = $this->leads->lock($id);
            $this->assertNotConverted($lead);
            $this->leads->update($lead, ['status' => $status]);
            if ($status === 'lost') {
                $this->followUps->dropPlanned($lead);
            }

            return $this->get($id);
        });
    }

    /** Makes a customer of the lead, or joins it to one that is already there. */
    public function convert(int $id, ?int $customerId, int $companyId): Lead
    {
        return DB::transaction(function () use ($id, $customerId, $companyId) {
            $lead = $this->leads->lock($id);
            $this->assertNotConverted($lead);

            $customerId ??= $this->customers->create([
                'company_id' => $companyId, 'name' => $lead->customerName(), 'phone' => $lead->phone, 'email' => $lead->email,
            ])->id;
            $this->leads->update($lead, ['status' => 'converted', 'customer_id' => $customerId]);
            $this->leads->giveOpportunitiesTo($lead, $customerId);

            return $this->get($id);
        });
    }

    public function delete(int $id): void
    {
        DB::transaction(function () use ($id) {
            $lead = $this->leads->findOrFail($id);
            if ($lead->status === 'converted' || $lead->opportunities->isNotEmpty()) {
                throw ValidationException::withMessages(['lead' => __('This lead has opportunities or became a customer. Mark it as lost instead of deleting it.')]);
            }
            $this->followUps->dropPlanned($lead);
            $this->leads->delete($lead);
        });
    }

    private function assertNotConverted(Lead $lead): void
    {
        if ($lead->status === 'converted') {
            throw ValidationException::withMessages(['status' => __('This lead is already a customer.')]);
        }
    }
}

<?php

namespace App\Modules\CRM\Services;

use App\Base\BaseService;
use App\Modules\CRM\Models\FollowUp;
use App\Modules\CRM\Repositories\Interfaces\FollowUpRepositoryInterface;
use App\Modules\CRM\Repositories\Interfaces\LeadRepositoryInterface;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class FollowUpService extends BaseService
{
    public function __construct(
        private readonly FollowUpRepositoryInterface $followUps,
        private readonly LeadRepositoryInterface $leads,
    ) {}

    public function list(array $filters): LengthAwarePaginator
    {
        return $this->followUps->list($filters);
    }

    /** `is_done`: it already happened, and is only being written down. */
    public function create(array $data): FollowUp
    {
        return DB::transaction(function () use ($data) {
            $done     = ! empty($data['is_done']);
            $followUp = $this->followUps->create(array_diff_key($data, ['is_done' => 0]) + ['assigned_to' => auth()->id()] + ($done ? ['done_on' => $data['due_on']] : []));
            if ($done) {
                $this->contacted($followUp);
            }

            return $this->followUps->findOrFail($followUp->id);
        });
    }

    public function update(int $id, array $data): FollowUp
    {
        $this->followUps->update($this->planned($id), $data);

        return $this->followUps->findOrFail($id);
    }

    /** @param array{type: string, due_on: string, notes?: ?string}|null $next planned at the same time */
    public function finish(int $id, ?string $result, ?array $next): FollowUp
    {
        return DB::transaction(function () use ($id, $result, $next) {
            $followUp = $this->planned($id);
            $this->followUps->update($followUp, ['done_on' => now()->toDateString(), 'result' => $result]);
            $this->contacted($followUp);

            if ($next) {
                $this->followUps->create($next + $followUp->only(['company_id', 'lead_id', 'opportunity_id', 'assigned_to']));
            }

            return $this->followUps->findOrFail($id);
        });
    }

    public function delete(int $id): void
    {
        $this->followUps->delete($this->planned($id));
    }

    /** What was done is history, and stays as it was written. */
    private function planned(int $id): FollowUp
    {
        $followUp = $this->followUps->findOrFail($id);
        if ($followUp->done_on) {
            throw ValidationException::withMessages(['follow_up' => __('This follow-up is already done.')]);
        }

        return $followUp;
    }

    private function contacted(FollowUp $followUp): void
    {
        if ($followUp->lead?->status === 'new') {
            $this->leads->update($followUp->lead, ['status' => 'contacted']);
        }
    }
}

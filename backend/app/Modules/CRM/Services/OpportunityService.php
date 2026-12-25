<?php

namespace App\Modules\CRM\Services;

use App\Base\BaseService;
use App\Modules\CRM\Models\Opportunity;
use App\Modules\CRM\Repositories\Interfaces\FollowUpRepositoryInterface;
use App\Modules\CRM\Repositories\Interfaces\LeadRepositoryInterface;
use App\Modules\CRM\Repositories\Interfaces\OpportunityRepositoryInterface;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OpportunityService extends BaseService
{
    public function __construct(
        private readonly OpportunityRepositoryInterface $opportunities,
        private readonly LeadRepositoryInterface $leads,
        private readonly FollowUpRepositoryInterface $followUps,
    ) {}

    public function list(array $filters): LengthAwarePaginator
    {
        return $this->opportunities->list($filters);
    }

    /** Open opportunities by stage, and what was won and lost this month. */
    public function summary(?int $userId): array
    {
        $stages = $this->opportunities->stages(now()->startOfMonth()->toDateString(), $userId);
        $rows   = array_map(fn (string $stage) => [
            'stage' => $stage, 'count' => (int) ($stages[$stage]->count ?? 0), 'amount' => (int) ($stages[$stage]->amount ?? 0),
        ], Opportunity::STAGES);

        $open = array_slice($rows, 0, count(Opportunity::OPEN));

        return ['stages' => $rows, 'open_count' => array_sum(array_column($open, 'count')), 'open_amount' => array_sum(array_column($open, 'amount'))];
    }

    public function get(int $id): Opportunity
    {
        $opportunity = $this->opportunities->findOrFail($id);

        return $opportunity->setRelation('history', $this->followUps->historyOf($opportunity));
    }

    public function create(array $data): Opportunity
    {
        // A lead that is already a customer gives its customer.
        if (! empty($data['lead_id'])) {
            $data['customer_id'] = $this->leads->findOrFail($data['lead_id'])->customer_id;
        }

        return $this->get($this->opportunities->create($data + ['assigned_to' => auth()->id()])->id);
    }

    public function update(int $id, array $data): Opportunity
    {
        $this->opportunities->update($this->opportunities->findOrFail($id), $data);

        return $this->get($id);
    }

    public function setStage(int $id, string $stage, ?string $lostReason = null): Opportunity
    {
        return DB::transaction(function () use ($id, $stage, $lostReason) {
            $opportunity = $this->opportunities->lock($id);
            if ($stage !== 'won' && $this->opportunities->isOrdered($opportunity)) {
                throw ValidationException::withMessages(['stage' => __('It has a sales order, so it stays won.')]);
            }
            $this->move($opportunity, $stage, $lostReason);

            return $this->get($id);
        });
    }

    public function delete(int $id): void
    {
        DB::transaction(function () use ($id) {
            $opportunity = $this->opportunities->findOrFail($id);
            if ($opportunity->quotations->isNotEmpty()) {
                throw ValidationException::withMessages(['opportunity' => __('This opportunity has a quotation. Mark it as lost instead of deleting it.')]);
            }
            $this->followUps->dropPlanned($opportunity);
            $this->opportunities->delete($opportunity);
        });
    }

    // ── Called when its quotations change ─────────────────────────────────────

    /** A quotation is being written for it. */
    public function quoted(int $id, int $customerId): void
    {
        $opportunity = $this->opportunities->lock($id);
        if ($opportunity->customer_id !== $customerId) {
            throw ValidationException::withMessages(['customer_id' => __('The quotation must be for the customer of the opportunity.')]);
        }
        if (! $opportunity->isOpen()) {
            throw ValidationException::withMessages(['opportunity_id' => __('This opportunity is closed.')]);
        }
        if (in_array($opportunity->stage, ['new', 'qualified'], true)) {
            $this->move($opportunity, 'proposal');
        }
    }

    /** Its quotation became a sales order. */
    public function ordered(int $id): void
    {
        $opportunity = $this->opportunities->lock($id);
        if ($opportunity->stage !== 'won') {
            $this->move($opportunity, 'won');
        }
    }

    private function move(Opportunity $opportunity, string $stage, ?string $lostReason = null): void
    {
        $closed = in_array($stage, ['won', 'lost'], true);

        $this->opportunities->update($opportunity, [
            'stage'       => $stage,
            'closed_on'   => ! $closed ? null : ($stage === $opportunity->stage ? $opportunity->closed_on : now()->toDateString()),
            'lost_reason' => $stage === 'lost' ? $lostReason : null,
        ]);
        if ($stage === 'lost') {
            $this->followUps->dropPlanned($opportunity);
        }
    }
}

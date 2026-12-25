<?php

namespace App\Modules\CRM\Repositories;

use App\Base\BaseRepository;
use App\Modules\CRM\Models\FollowUp;
use App\Modules\CRM\Models\Lead;
use App\Modules\CRM\Models\Opportunity;
use App\Modules\CRM\Repositories\Interfaces\FollowUpRepositoryInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

class FollowUpRepository extends BaseRepository implements FollowUpRepositoryInterface
{
    protected const WITH = ['assignedTo', 'lead', 'opportunity.lead', 'opportunity.customer'];

    protected const SEARCH = ['notes', 'result', 'lead.name', 'lead.company_name', 'opportunity.title', 'opportunity.customer.name'];

    protected const FILTERS = ['assigned_to', 'type'];

    protected const DATE = 'due_on';

    protected const ORDER = ['due_on' => 'asc', 'id' => 'asc'];

    public function __construct(FollowUp $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): FollowUp
    {
        return $this->model->with(self::WITH)->findOrFail($id);
    }

    public function historyOf(Lead|Opportunity $subject): Collection
    {
        return $this->model->with(self::WITH)
            ->where(fn (Builder $q) => $subject instanceof Lead
                ? $q->where('lead_id', $subject->id)
                : $q->where('opportunity_id', $subject->id)->when($subject->lead_id, fn ($q, $lead) => $q->orWhere('lead_id', $lead)))
            ->orderByRaw('done_on IS NOT NULL')->orderByRaw('IF(done_on IS NULL, due_on, NULL)')->orderByDesc('done_on')->orderByDesc('id')
            ->get();
    }

    public function dropPlanned(Lead|Opportunity $subject): void
    {
        $subject->followUps()->whereNull('done_on')->delete();
    }

    /** when: overdue, due (today or late), upcoming or done. Without it, what is still to be done. */
    protected function applyFilters(Builder $query, array $filters): void
    {
        $today = today()->toDateString();

        match ($filters['when'] ?? null) {
            'done'     => $query->whereNotNull('done_on')->orderByDesc('done_on'),
            'overdue'  => $query->whereNull('done_on')->where('due_on', '<', $today),
            'due'      => $query->whereNull('done_on')->where('due_on', '<=', $today),
            'upcoming' => $query->whereNull('done_on')->where('due_on', '>', $today),
            default    => $query->whereNull('done_on'),
        };
    }
}

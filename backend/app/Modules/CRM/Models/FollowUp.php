<?php

namespace App\Modules\CRM\Models;

use App\Models\BaseModel;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A call, a visit or a message. Without `done_on` it is still to be done. */
class FollowUp extends BaseModel
{
    public const TYPES = ['call', 'meeting', 'message', 'email', 'other'];

    protected $fillable = ['company_id', 'lead_id', 'opportunity_id', 'type', 'due_on', 'notes', 'assigned_to', 'done_on', 'result'];

    protected function casts(): array
    {
        return ['due_on' => 'date', 'done_on' => 'date'];
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class)->withTrashed();
    }

    public function opportunity(): BelongsTo
    {
        return $this->belongsTo(Opportunity::class)->withTrashed();
    }

    public function assignedTo(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to')->withTrashed();
    }
}

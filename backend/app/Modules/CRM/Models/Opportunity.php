<?php

namespace App\Modules\CRM\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Models\User;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\Quotation;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A sale that may happen. The amount is what is expected, not what is invoiced. */
class Opportunity extends BaseModel
{
    use LogsActivity;

    public const OPEN = ['new', 'qualified', 'proposal', 'negotiation'];

    public const STAGES = [...self::OPEN, 'won', 'lost'];

    protected $fillable = [
        'company_id', 'lead_id', 'customer_id', 'title', 'amount', 'stage', 'expected_on', 'closed_on', 'lost_reason', 'notes', 'assigned_to',
    ];

    protected $attributes = ['stage' => 'new'];

    protected function casts(): array
    {
        return ['amount' => 'integer', 'expected_on' => 'date', 'closed_on' => 'date'];
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class)->withTrashed();
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class)->withTrashed();
    }

    public function assignedTo(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to')->withTrashed();
    }

    public function followUps(): HasMany
    {
        return $this->hasMany(FollowUp::class);
    }

    public function quotations(): HasMany
    {
        return $this->hasMany(Quotation::class);
    }

    public function isOpen(): bool
    {
        return in_array($this->stage, self::OPEN, true);
    }

    /** Who may buy. */
    public function partyName(): ?string
    {
        return $this->customer?->name ?? $this->lead?->customerName();
    }

    public function activityLabel(): string
    {
        return "OP-{$this->id} {$this->title}";
    }
}

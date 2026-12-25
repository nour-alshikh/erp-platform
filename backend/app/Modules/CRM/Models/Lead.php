<?php

namespace App\Modules\CRM\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Models\User;
use App\Modules\Sales\Models\Customer;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Someone who may become a customer. When they do, the lead stays as the history of how it began. */
class Lead extends BaseModel
{
    use LogsActivity;

    public const SOURCES = ['phone', 'walk_in', 'website', 'social_media', 'referral', 'exhibition', 'other'];

    protected $fillable = [
        'company_id', 'name', 'company_name', 'phone', 'email', 'source', 'notes', 'assigned_to', 'status', 'customer_id',
    ];

    protected $attributes = ['status' => 'new'];

    public function assignedTo(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to')->withTrashed();
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class)->withTrashed();
    }

    public function opportunities(): HasMany
    {
        return $this->hasMany(Opportunity::class);
    }

    public function followUps(): HasMany
    {
        return $this->hasMany(FollowUp::class);
    }

    /** What a customer made from this lead is called. */
    public function customerName(): string
    {
        return $this->company_name ?: $this->name;
    }
}

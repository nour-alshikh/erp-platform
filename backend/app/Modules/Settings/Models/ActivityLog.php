<?php

namespace App\Modules\Settings\Models;

use App\Models\BaseModel;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One change to a record. Written by the LogsActivity trait and never edited. */
class ActivityLog extends BaseModel
{
    protected $fillable = ['company_id', 'user_id', 'event', 'subject_type', 'subject_id', 'label', 'old', 'new'];

    protected function casts(): array
    {
        return ['old' => 'array', 'new' => 'array'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }
}

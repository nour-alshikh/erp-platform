<?php

namespace App\Modules\Accounting\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\HasMany;

class JournalEntry extends BaseModel
{
    use LogsActivity;

    protected $fillable = ['company_id', 'date', 'reference', 'description', 'type', 'source_type', 'source_id', 'status'];

    protected function casts(): array
    {
        return ['date' => 'date'];
    }

    public function lines(): HasMany
    {
        return $this->hasMany(JournalLine::class);
    }

    public function getTotalDebitAttribute(): int
    {
        return $this->lines->sum('debit');
    }

    public function getTotalCreditAttribute(): int
    {
        return $this->lines->sum('credit');
    }

    public function activityLabel(): string
    {
        return 'JE-'.$this->id;
    }

    /** Entries posted by a document are part of the log of that document. */
    protected function isActivityLogged(): bool
    {
        return $this->source_type === null;
    }
}

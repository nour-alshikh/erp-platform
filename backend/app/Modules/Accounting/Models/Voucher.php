<?php

namespace App\Modules\Accounting\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Models\Company;
use App\Modules\Settings\Models\Branch;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class Voucher extends BaseModel
{
    use LogsActivity;

    protected $fillable = [
        'company_id', 'type', 'number', 'date', 'amount', 'currency', 'exchange_rate', 'base_amount', 'exchange_difference', 'method', 'reference', 'notes', 'branch_id',
        'party_type', 'party_id', 'return_note_id', 'cash_account_id', 'counter_account_id',
        'status', 'cancelled_on', 'journal_entry_id', 'cancel_journal_entry_id',
    ];

    protected function casts(): array
    {
        return [
            'date'         => 'date',
            'cancelled_on' => 'date',
            'amount'       => 'integer',
            'exchange_rate' => 'decimal:6',
            'base_amount'  => 'integer', // in the company's currency
            'exchange_difference' => 'integer',
        ];
    }

    /** Customer, vendor or employee (see the morph map in AppServiceProvider). */
    public function party(): MorphTo
    {
        return $this->morphTo()->withTrashed();
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    /** Set when this voucher pays back the credit left on a return. */
    public function returnNote(): BelongsTo
    {
        return $this->belongsTo(ReturnNote::class);
    }

    /** Empty when the money belongs to the whole company. */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class)->withTrashed();
    }

    public function cashAccount(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'cash_account_id');
    }

    public function counterAccount(): BelongsTo
    {
        return $this->belongsTo(Account::class, 'counter_account_id');
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(VoucherAllocation::class);
    }

    /** The part held as an advance: paid by or to the party but not applied to a document yet. */
    public function getUnallocatedAttribute(): int
    {
        return in_array($this->party_type, ['customer', 'vendor'], true) && ! $this->return_note_id
            ? $this->amount - (int) $this->allocations->sum('amount')
            : 0;
    }

    /** What the voucher changed in the party's balance: its value less any gain or loss on the exchange rate. */
    public function getPartyAmountAttribute(): int
    {
        return $this->base_amount - $this->exchange_difference;
    }

    /** Together with what came up later, when the advance was used. */
    public function getTotalExchangeDifferenceAttribute(): int
    {
        return $this->exchange_difference + (int) $this->allocations->sum('exchange_difference');
    }

    /** The same advance in the books. */
    public function getUnallocatedBaseAttribute(): int
    {
        return $this->party_amount - (int) $this->allocations->sum(fn ($a) => $a->base_amount + $a->exchange_difference);
    }
}

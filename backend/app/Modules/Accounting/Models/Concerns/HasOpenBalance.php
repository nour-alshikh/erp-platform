<?php

namespace App\Modules\Accounting\Models\Concerns;

use App\Helpers\MoneyHelper;
use Illuminate\Database\Eloquent\Model;

/**
 * An invoice or bill that is paid over time. Its amounts are in its own currency; `base_total` and
 * `base_settled` are the same debt in the company's currency, at the exchange rate of the document.
 */
trait HasOpenBalance
{
    protected static function bootHasOpenBalance(): void
    {
        static::saving(function (Model $document) {
            if ($document->isDirty(['total', 'exchange_rate']) && ! $document->isDirty('base_total')) {
                $document->base_total = MoneyHelper::convert((int) $document->total, $document->exchange_rate ?? 1);
            }
        });
    }

    protected function initializeHasOpenBalance(): void
    {
        $this->mergeFillable(['currency', 'exchange_rate', 'base_total']);
        $this->mergeCasts(['exchange_rate' => 'decimal:6', 'base_total' => 'integer', 'base_settled' => 'integer']);
    }

    /** What is still open in the books. */
    public function getBaseDueAttribute(): int
    {
        return $this->status === 'cancelled' ? 0 : $this->base_total - $this->base_settled;
    }

    /** What paying $amount of the balance takes off the books. */
    public function baseOf(int $amount): int
    {
        return MoneyHelper::release($amount, $this->balance_due, $this->base_due, $this->exchange_rate);
    }
}

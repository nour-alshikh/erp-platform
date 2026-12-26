<?php

namespace App\Models\Concerns;

use App\Modules\Settings\Models\ActivityLog;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Str;

/**
 * Writes who created, changed, confirmed, cancelled or deleted a record, with the old and new values.
 * The log is saved in the same transaction as the change, so neither can exist without the other.
 */
trait LogsActivity
{
    private const NEVER_LOGGED = [
        'id', 'company_id', 'created_at', 'updated_at', 'deleted_at',
        // Calculated from the amounts and the exchange rate.
        'base_total', 'base_settled', 'base_amount', 'base_applied', 'exchange_difference',
    ];

    private const CANCELLED = ['cancelled', 'voided', 'rejected'];

    private const UNCONFIRMED = ['draft', 'pending'];

    protected static function bootLogsActivity(): void
    {
        static::created(fn (Model $model) => $model->logActivity(
            'created', null, $model->activityValues($model->filledAttributes()),
        ));
        static::updated(function (Model $model) {
            $changed = array_intersect_key($model->getChanges(), $model->activityAttributes($model->getChanges()));
            if ($changed) {
                $model->logActivity(
                    $model->activityEvent(),
                    $model->activityValues(array_intersect_key($model->getRawOriginal(), $changed)),
                    $model->activityValues($changed),
                );
            }
        });
        static::deleted(fn (Model $model) => $model->logActivity(
            'deleted', $model->activityValues($model->filledAttributes()), null,
        ));
    }

    /** Also called directly for changes that no single model event describes. */
    public function logActivity(string $event, ?array $old, ?array $new): void
    {
        if (! $this->isActivityLogged()) {
            return;
        }

        ActivityLog::create([
            'company_id'   => $this->activityCompanyId(),
            'user_id'      => auth()->id(),
            'event'        => $event,
            'subject_type' => Str::snake(class_basename($this)),
            'subject_id'   => $this->getKey(),
            'label'        => Str::limit($this->activityLabel(), 180),
            'old'          => $old,
            'new'          => $new,
        ]);
    }

    /** Logs lines that were replaced by others, which is how draft documents are edited. */
    public function logLineChanges(array $before): void
    {
        $after = $this->activityLines();

        if ($before !== $after) {
            $this->logActivity('updated', ['lines' => $before], ['lines' => $after]);
        }
    }

    /** @return string[] the lines of a document as short texts */
    public function activityLines(): array
    {
        return $this->lines()->get()->map(fn (Model $line) => $line->account_id
            ? "{$line->account->code} {$line->account->name}: ".money($line->debit - $line->credit)
            : "{$line->product?->name} × {$line->qty}: ".money($line->total))->all();
    }

    /** What users call this record. */
    public function activityLabel(): string
    {
        foreach (['number', 'invoice_number', 'bill_number', 'transaction_number', 'return_number', 'name'] as $attribute) {
            if ($this->getAttribute($attribute)) {
                return (string) $this->getAttribute($attribute);
            }
        }

        return '#'.$this->getKey();
    }

    protected function isActivityLogged(): bool
    {
        return true;
    }

    protected function activityCompanyId(): int
    {
        return $this->company_id;
    }

    /** Attributes this model leaves out of the log. @return string[] */
    protected function unloggedAttributes(): array
    {
        return ['journal_entry_id', 'cancel_journal_entry_id'];
    }

    private function filledAttributes(): array
    {
        return array_filter($this->getAttributes(), fn ($value) => $value !== null);
    }

    private function activityAttributes(array $attributes): array
    {
        // The rate of a document in the company's own currency is always 1.
        $ownCurrency = array_key_exists('currency', $this->getAttributes()) && $this->getAttribute('currency') === null;

        return array_diff_key($attributes, array_flip([
            ...self::NEVER_LOGGED, ...$this->unloggedAttributes(), ...($ownCurrency ? ['exchange_rate'] : []),
        ]));
    }

    private function activityEvent(): string
    {
        $new = $this->getChanges()['status'] ?? null;

        return match (true) {
            isset($this->getChanges()['cancelled_on'])                          => 'cancelled',
            $new === null                                                       => 'updated',
            in_array($new, self::CANCELLED, true)                               => 'cancelled',
            in_array($this->getRawOriginal('status'), self::UNCONFIRMED, true) => 'confirmed',
            default                                                             => 'updated',
        };
    }

    /** Values as people read them: dates without a time, and the name of a related record instead of its id. */
    private function activityValues(array $attributes): array
    {
        $values = [];

        foreach ($this->activityAttributes($attributes) as $name => $value) {
            $relation = str_ends_with($name, '_id') ? Str::camel(substr($name, 0, -3)) : Str::camel($name);

            if (! is_bool($value) && preg_match('/_(id|by|to)$/', $name) && method_exists($this, $relation)) {
                $values[preg_replace('/_id$/', '', $name)] = $value === null
                    ? null
                    : $this->relatedLabel($this->{$relation}(), $attributes, $value);
            } elseif ($this->hasCast($name, ['date'])) {
                $values[$name] = $value === null ? null : substr((string) $value, 0, 10);
            } elseif ($this->hasCast($name, ['boolean'])) {
                $values[$name] = (bool) $value;
            } else {
                $values[$name] = $value;
            }
        }

        return $values;
    }

    private function relatedLabel(Relation $relation, array $attributes, mixed $id): string
    {
        $related = $relation instanceof BelongsTo
            ? $relation->getRelated()->newQueryWithoutScopes()->find($id)
            : null;

        return match (true) {
            $related === null                              => "#{$id}",
            method_exists($related, 'activityLabel')      => $related->activityLabel(),
            default                                        => $related->name ?? "#{$id}",
        };
    }
}

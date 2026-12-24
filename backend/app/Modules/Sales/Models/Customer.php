<?php

namespace App\Modules\Sales\Models;

use App\Models\BaseModel;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Customer extends BaseModel
{
    public const DEFAULT_PAYMENT_TERMS_DAYS = 30;

    protected $fillable = ['company_id', 'name', 'email', 'phone', 'credit_limit', 'payment_terms_days', 'balance'];

    protected $attributes = ['payment_terms_days' => self::DEFAULT_PAYMENT_TERMS_DAYS];

    protected function casts(): array
    {
        return [
            'credit_limit'       => 'integer',
            'payment_terms_days' => 'integer',
            'balance'            => 'integer',
        ];
    }

    public function quotations(): HasMany
    {
        return $this->hasMany(Quotation::class);
    }

    public function salesOrders(): HasMany
    {
        return $this->hasMany(SalesOrder::class);
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }
}

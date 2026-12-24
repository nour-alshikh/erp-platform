<?php

namespace App\Modules\Purchasing\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Vendor extends BaseModel
{
    use LogsActivity;

    public const DEFAULT_PAYMENT_TERMS_DAYS = 30;

    protected $fillable = ['company_id', 'name', 'email', 'phone', 'payment_terms_days', 'balance'];

    protected $attributes = ['payment_terms_days' => self::DEFAULT_PAYMENT_TERMS_DAYS];

    protected function casts(): array
    {
        return ['payment_terms_days' => 'integer', 'balance' => 'integer'];
    }

    public function purchaseOrders(): HasMany
    {
        return $this->hasMany(PurchaseOrder::class);
    }

    public function vendorBills(): HasMany
    {
        return $this->hasMany(VendorBill::class);
    }

    /** Changes with every document, and each document has its own log. */
    protected function unloggedAttributes(): array
    {
        return ['balance'];
    }
}

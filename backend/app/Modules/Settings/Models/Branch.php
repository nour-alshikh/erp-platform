<?php

namespace App\Modules\Settings\Models;

use App\Models\BaseModel;
use App\Models\Concerns\LogsActivity;
use App\Modules\HR\Models\Employee;
use App\Modules\Inventory\Models\Warehouse;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A part of one company, such as a shop. It shares the company's accounts, products and customers. */
class Branch extends BaseModel
{
    use LogsActivity;

    protected $fillable = ['company_id', 'name', 'address', 'phone'];

    public function warehouses(): HasMany
    {
        return $this->hasMany(Warehouse::class);
    }

    public function employees(): HasMany
    {
        return $this->hasMany(Employee::class);
    }
}

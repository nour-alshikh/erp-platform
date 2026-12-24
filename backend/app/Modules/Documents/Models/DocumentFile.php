<?php

namespace App\Modules\Documents\Models;

use App\Models\BaseModel;

class DocumentFile extends BaseModel
{
    /** Type => the permission that opens the same document on the screen. */
    public const PERMISSIONS = [
        'invoice'        => 'view-sales',
        'quotation'      => 'view-sales',
        'purchase_order' => 'view-purchasing',
        'voucher'        => 'view-accounting',
        'payslip'        => 'manage-payroll',
    ];

    protected $fillable = ['company_id', 'user_id', 'type', 'source_id', 'employee_id', 'locale', 'status', 'name', 'path'];

    protected $attributes = ['status' => 'pending'];
}

<?php

namespace App\Modules\CRM\Requests;

use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class ConvertLeadRequest extends FormRequest
{
    public function rules(): array
    {
        // Left out to add a new customer.
        return ['customer_id' => ['nullable', 'integer', InCompany::exists('customers')]];
    }
}

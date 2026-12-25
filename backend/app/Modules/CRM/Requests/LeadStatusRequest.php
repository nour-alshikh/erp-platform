<?php

namespace App\Modules\CRM\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** A lead becomes "converted" only by making a customer of it. */
class LeadStatusRequest extends FormRequest
{
    public function rules(): array
    {
        return ['status' => ['required', 'in:new,contacted,lost']];
    }
}

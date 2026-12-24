<?php

namespace App\Modules\HR\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ApprovePayrollRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'paid_from' => ['nullable', 'in:cash,bank'],
        ];
    }
}

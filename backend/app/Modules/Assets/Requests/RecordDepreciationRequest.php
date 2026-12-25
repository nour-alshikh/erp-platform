<?php

namespace App\Modules\Assets\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RecordDepreciationRequest extends FormRequest
{
    public function rules(): array
    {
        return ['through' => ['required', 'date_format:Y-m', 'before_or_equal:'.now()->format('Y-m')]];
    }
}

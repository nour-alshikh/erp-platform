<?php

namespace App\Modules\Settings\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UploadLogoRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            // SVG is left out because it can contain scripts.
            'logo' => ['required', 'file', 'mimes:png,jpg,jpeg,webp', 'max:512', 'dimensions:max_width=3000,max_height=3000'],
        ];
    }

    public function messages(): array
    {
        return [
            'logo.mimes' => __('The logo must be a PNG, JPG or WebP image.'),
            'logo.max'   => __('The logo must be 512 KB or smaller.'),
        ];
    }
}

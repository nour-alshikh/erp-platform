<?php

namespace App\Modules\Notifications\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReadNotificationsRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'keys'   => ['required', 'array', 'max:500'],
            'keys.*' => ['required', 'string', 'max:60', 'distinct'],
        ];
    }
}

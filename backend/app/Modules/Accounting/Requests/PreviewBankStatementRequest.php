<?php

namespace App\Modules\Accounting\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PreviewBankStatementRequest extends FormRequest
{
    public function rules(): array
    {
        return ['file' => ['required', 'file', 'extensions:csv,txt,xlsx', 'max:2048']];
    }

    public function messages(): array
    {
        return [
            'file.extensions' => __('Choose an Excel (.xlsx) or CSV file. Other files can be opened in Excel and saved as .xlsx.'),
            'file.max'        => __('The file must be 2 MB or smaller.'),
        ];
    }
}

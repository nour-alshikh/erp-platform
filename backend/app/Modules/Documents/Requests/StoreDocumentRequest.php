<?php

namespace App\Modules\Documents\Requests;

use App\Modules\Documents\Models\DocumentFile;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreDocumentRequest extends FormRequest
{
    public function authorize(): bool
    {
        $type       = $this->input('type');
        $permission = is_string($type) ? (DocumentFile::PERMISSIONS[$type] ?? null) : null;

        // An unknown type is a validation error, not a missing permission.
        return $permission === null || $this->user()->can($permission);
    }

    public function rules(): array
    {
        return [
            'type'        => ['required', 'string', Rule::in(array_keys(DocumentFile::PERMISSIONS))],
            'source_id'   => ['required', 'integer'],
            'employee_id' => ['nullable', 'integer', 'required_if:type,payslip'],
        ];
    }
}

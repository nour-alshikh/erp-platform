<?php

namespace App\Modules\Accounting\Requests;

use App\Helpers\BuiltinText;
use App\Modules\Accounting\Models\Account;
use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;

class UpdateAccountRequest extends FormRequest
{
    /** The form shows a basic account in the user's language. Saving it as shown must not rename it. */
    protected function prepareForValidation(): void
    {
        $saved = Account::find($this->route('account'))?->name;

        if ($saved !== null && $this->input('name') === BuiltinText::translate($saved)) {
            $this->merge(['name' => $saved]);
        }
    }

    public function rules(): array
    {
        return [
            'code'      => ['sometimes', 'string', 'max:20'],
            'name'      => ['sometimes', 'string', 'max:255'],
            'type'      => ['sometimes', 'in:asset,liability,equity,income,expense'],
            'parent_id' => ['nullable', 'integer', InCompany::exists('accounts')],
            'is_cash'   => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}

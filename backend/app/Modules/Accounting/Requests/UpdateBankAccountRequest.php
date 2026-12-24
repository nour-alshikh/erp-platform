<?php

namespace App\Modules\Accounting\Requests;

use App\Helpers\BuiltinText;
use App\Modules\Accounting\Models\BankAccount;
use Illuminate\Foundation\Http\FormRequest;

class UpdateBankAccountRequest extends FormRequest
{
    /** The form shows a basic account in the user's language. Saving it as shown must not rename it. */
    protected function prepareForValidation(): void
    {
        $saved = BankAccount::with('account')->find($this->route('bank_account'))?->account->name;

        if ($saved !== null && $this->input('name') === BuiltinText::translate($saved)) {
            $this->merge(['name' => $saved]);
        }
    }

    public function rules(): array
    {
        return [
            'name'           => ['required', 'string', 'max:255'],
            'bank_name'      => ['nullable', 'string', 'max:255'],
            'account_number' => ['nullable', 'string', 'max:50'],
            'iban'           => ['nullable', 'string', 'max:34'],
        ];
    }
}

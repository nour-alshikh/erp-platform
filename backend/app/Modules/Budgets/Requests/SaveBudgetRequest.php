<?php

namespace App\Modules\Budgets\Requests;

use App\Modules\Accounting\Repositories\Interfaces\AccountRepositoryInterface;
use App\Rules\InCompany;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/** The amounts of a budget. Its year and branch are only chosen when it is added. */
class SaveBudgetRequest extends FormRequest
{
    private const MOST = 100_000_000_000_000; // a trillion

    /** @var array<int, string> account id => type */
    private array $types = [];

    public function rules(): array
    {
        return [
            'lines'              => ['required', 'array', 'min:1', 'max:1000'],
            'lines.*.account_id' => ['required', 'integer', 'distinct', InCompany::exists('accounts')],
            'lines.*.amounts'    => ['required', 'array', 'list', 'size:12'],
            'lines.*.amounts.*'  => ['required', 'integer', 'between:-'.self::MOST.','.self::MOST],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $this->types = app(AccountRepositoryInterface::class)->all()->pluck('type', 'id')->all();

            foreach ($this->input('lines') as $i => $line) {
                if (! in_array($this->types[$line['account_id']], ['income', 'expense'], true)) {
                    $validator->errors()->add("lines.$i.account_id", __('A budget is for income and expense accounts only.'));
                }
            }
            if (! array_filter(array_merge(...array_column($this->input('lines'), 'amounts')))) {
                $validator->errors()->add('lines', __('Enter an amount for at least one account.'));
            }
        }];
    }

    /** The validated data, with the type of the account on every line. */
    public function budget(): array
    {
        $data          = $this->validated();
        $data['lines'] = array_map(fn (array $line) => [
            'account_id' => (int) $line['account_id'],
            'type'       => $this->types[$line['account_id']],
            'amounts'    => array_map('intval', $line['amounts']),
        ], $data['lines']);

        return $data;
    }
}

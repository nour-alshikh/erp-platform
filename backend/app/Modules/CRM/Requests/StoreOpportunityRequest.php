<?php

namespace App\Modules\CRM\Requests;

use App\Rules\InCompany;

/** Who may buy is chosen once: a lead or a customer. */
class StoreOpportunityRequest extends SaveOpportunityRequest
{
    public function rules(): array
    {
        return parent::rules() + [
            'lead_id'     => ['nullable', 'required_without:customer_id', 'integer', InCompany::exists('leads')],
            'customer_id' => ['nullable', 'prohibits:lead_id', 'integer', InCompany::exists('customers')],
        ];
    }
}

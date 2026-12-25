<?php

namespace App\Modules\Manufacturing\Requests;

use App\Rules\InCompany;

class StoreOrderRequest extends SaveOrderRequest
{
    public function rules(): array
    {
        return ['product_id' => ['required', 'integer', InCompany::exists('products')]] + parent::rules();
    }
}

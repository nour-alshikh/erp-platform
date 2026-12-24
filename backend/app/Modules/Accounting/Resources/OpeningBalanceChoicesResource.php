<?php

namespace App\Modules\Accounting\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OpeningBalanceChoicesResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $pick = fn (string $key, array $fields) => $this->resource[$key]->map->only($fields);

        return [
            'accounts'   => $pick('accounts', ['id', 'code', 'name', 'type']),
            'customers'  => $pick('customers', ['id', 'name']),
            'vendors'    => $pick('vendors', ['id', 'name']),
            'products'   => $pick('products', ['id', 'name', 'sku', 'cost_price']),
            'warehouses' => $pick('warehouses', ['id', 'name']),
        ];
    }
}

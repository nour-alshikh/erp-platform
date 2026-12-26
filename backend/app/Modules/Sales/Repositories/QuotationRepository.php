<?php

namespace App\Modules\Sales\Repositories;

use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\Sales\Models\Quotation;
use App\Modules\Sales\Repositories\Interfaces\QuotationRepositoryInterface;

class QuotationRepository extends BaseRepository implements QuotationRepositoryInterface
{
    protected const WITH = ['customer'];

    protected const SEARCH = ['customer.name', 'notes'];

    protected const NUMBER_PREFIX = 'QT';

    protected const FILTERS = ['status', 'customer_id'];

    protected const DATE = 'date';

    protected const ORDER = ['date' => 'desc', 'id' => 'desc'];

    protected const SORTS = [
        'id', 'customer.name', 'date', 'valid_until', 'status',
        'total' => 'total * exchange_rate',
    ];

    public function __construct(Quotation $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): Quotation
    {
        return $this->model->with(['customer', 'lines.product'])->findOrFail($id);
    }

    public function create(array $data): Quotation
    {
        return $this->model->create($data);
    }

    public function update(Model $quotation, array $data): Quotation
    {
        $quotation->update($data);
        return $quotation->fresh(['customer', 'lines.product']);
    }
}

<?php

namespace App\Modules\POS\Repositories;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use App\Base\BaseRepository;
use App\Modules\POS\Models\PosPayment;
use App\Modules\POS\Models\PosReturn;
use App\Modules\POS\Models\PosSession;
use App\Modules\POS\Models\PosTransaction;
use App\Modules\POS\Repositories\Interfaces\PosSessionRepositoryInterface;

class PosSessionRepository extends BaseRepository implements PosSessionRepositoryInterface
{
    protected const WITH = ['openedBy', 'warehouse'];

    protected const SEARCH = ['openedBy.name', 'warehouse.name'];

    protected const FILTERS = ['status'];

    protected const DATE = 'opened_at';

    protected const ORDER = ['opened_at' => 'desc', 'id' => 'desc'];

    protected const SORTS = [
        'id', 'warehouse.name', 'opened_at', 'closed_at', 'status', 'expected_cash', 'actual_cash',
        'variance' => '1.0 * actual_cash - expected_cash',
    ];

    public function __construct(PosSession $model)
    {
        parent::__construct($model);
    }

    public function findOrFail(int $id): PosSession
    {
        return $this->model->with(['openedBy', 'closedBy', 'warehouse'])->findOrFail($id);
    }

    public function create(array $data): PosSession
    {
        return $this->model->create($data);
    }

    public function update(Model $session, array $data): PosSession
    {
        $session->update($data);
        return $session->fresh();
    }

    /** Totals of a session. Voided sales are only counted under `voids`. */
    public function totals(int $sessionId): array
    {
        $sales   = fn (string $status) => PosTransaction::where('pos_session_id', $sessionId)->where('status', $status);
        $paid    = PosPayment::whereIn('pos_transaction_id', $sales('completed')->select('id'))
            ->groupBy('method')->selectRaw('method, SUM(amount) as amount')->pluck('amount', 'method');
        $returns = PosReturn::where('pos_session_id', $sessionId)->whereNull('cancelled_on')->get(['method', 'tax', 'total']);

        return [
            'sales'    => $this->sums($sales('completed'), ['subtotal', 'discount', 'tax', 'total']),
            'payments' => ['cash' => (int) ($paid['cash'] ?? 0), 'card' => (int) ($paid['card'] ?? 0)],
            'voids'    => $this->sums($sales('voided'), ['total']),
            'returns'  => [
                'count' => $returns->count(),
                'tax'   => $returns->sum('tax'),
                'total' => $returns->sum('total'),
                'cash'  => $returns->where('method', 'cash')->sum('total'),
                'card'  => $returns->where('method', 'card')->sum('total'),
            ],
        ];
    }

    /** @return array<string, int> the number of rows and the sum of each column */
    private function sums(Builder $query, array $columns): array
    {
        $sums = array_map(fn (string $column) => "SUM({$column}) as {$column}", $columns);

        return array_map('intval', (array) $query->toBase()->selectRaw('COUNT(*) as count, '.implode(', ', $sums))->first());
    }

    public function activeForUser(int $userId): ?PosSession
    {
        return $this->model
            ->with('warehouse')
            ->where('opened_by', $userId)
            ->where('status', 'open')
            ->first();
    }
}

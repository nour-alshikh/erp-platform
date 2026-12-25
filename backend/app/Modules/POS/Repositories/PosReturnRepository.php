<?php

namespace App\Modules\POS\Repositories;

use App\Base\BaseRepository;
use App\Models\Company;
use App\Modules\POS\Models\PosReturn;
use App\Modules\POS\Models\PosSession;
use App\Modules\POS\Models\PosTransaction;
use App\Modules\POS\Repositories\Interfaces\PosReturnRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

class PosReturnRepository extends BaseRepository implements PosReturnRepositoryInterface
{
    private const RECEIPT = ['lines.product', 'lines.returnLines', 'payments', 'returns'];

    public function __construct(PosReturn $model)
    {
        parent::__construct($model);
    }

    public function forSession(int $sessionId): Collection
    {
        return $this->model->with(['lines.product', 'transaction'])
            ->where('pos_session_id', $sessionId)->orderByDesc('id')->get();
    }

    public function findReceipt(string $number): PosTransaction
    {
        return PosTransaction::with(self::RECEIPT)->where('transaction_number', $number)->firstOrFail();
    }

    public function lockReceipt(int $id): PosTransaction
    {
        return PosTransaction::with(self::RECEIPT)->lockForUpdate()->findOrFail($id);
    }

    public function lock(int $id): PosReturn
    {
        return $this->model->with(['lines', 'transaction'])->lockForUpdate()->findOrFail($id);
    }

    public function lockSession(int $id): PosSession
    {
        return PosSession::lockForUpdate()->findOrFail($id);
    }

    public function lockOpenSession(int $userId): ?PosSession
    {
        return PosSession::where('opened_by', $userId)->where('status', 'open')->lockForUpdate()->first();
    }

    public function createWithLines(array $data, array $lines): PosReturn
    {
        $return = $this->model->create($data);
        $return->lines()->createMany(array_map(fn ($line) => $line + ['company_id' => $return->company_id], $lines));

        return $return;
    }

    public function update(Model $return, array $data): PosReturn
    {
        $return->update($data);

        return $return->load(['lines.product', 'transaction']);
    }

    public function takeFromDrawer(PosSession $session, int $cents): void
    {
        $session->decrement('expected_cash', $cents);
    }

    /** RET-20261224-0001. Locks the company, so call it first inside the transaction. */
    public function nextNumber(int $companyId): string
    {
        Company::whereKey($companyId)->lockForUpdate()->first();

        $prefix = 'RET-'.now()->format('Ymd').'-';
        $last   = $this->model->withTrashed()
            ->where('company_id', $companyId)
            ->where('return_number', 'like', $prefix.'%')
            ->selectRaw('MAX(CAST(SUBSTRING(return_number, ?) AS UNSIGNED)) as last', [strlen($prefix) + 1])
            ->value('last');

        return $prefix.str_pad((string) ((int) $last + 1), 4, '0', STR_PAD_LEFT);
    }
}

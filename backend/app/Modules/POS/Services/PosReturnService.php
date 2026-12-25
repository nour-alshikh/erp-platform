<?php

namespace App\Modules\POS\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Modules\Accounting\Repositories\Interfaces\BankRepositoryInterface;
use App\Modules\Accounting\Services\AccountingService;
use App\Modules\Inventory\Services\StockReturnService;
use App\Modules\Manufacturing\Services\ReservationService;
use App\Modules\POS\Models\PosReturn;
use App\Modules\POS\Models\PosSession;
use App\Modules\POS\Models\PosTransaction;
use App\Modules\POS\Repositories\Interfaces\PosReturnRepositoryInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Takes back goods sold on any receipt, old or new, and pays for them from the session that is open now. */
class PosReturnService extends BaseService
{
    public function __construct(
        private readonly PosReturnRepositoryInterface $returns,
        private readonly StockReturnService $stock,
        private readonly AccountingService $accounting,
        private readonly ReservationService $reservations,
        private readonly BankRepositoryInterface $bank,
    ) {}

    public function forSession(int $sessionId): Collection
    {
        return $this->returns->forSession($sessionId);
    }

    public function findReceipt(string $number): PosTransaction
    {
        return $this->returns->findReceipt($number);
    }

    public function create(array $data, int $userId, int $companyId): PosReturn
    {
        return DB::transaction(function () use ($data, $userId, $companyId) {
            $number  = $this->returns->nextNumber($companyId);
            $receipt = $this->returns->lockReceipt($data['pos_transaction_id']);
            $session = $this->returns->lockOpenSession($userId)
                ?? throw ValidationException::withMessages(['session' => __('Open a session first. The refund is paid from its drawer.')]);

            if ($receipt->status === 'voided') {
                throw ValidationException::withMessages(['pos_transaction_id' => __('This sale was voided.')]);
            }

            $lines = array_map(fn (array $line) => $this->returnLine($receipt, $line), $data['lines']);
            $net   = array_sum(array_column($lines, 'total'));
            $tax   = array_sum(array_column($lines, 'tax'));
            $total = $net + $tax;
            $cost  = array_sum(array_column($lines, 'cost_total'));
            $this->assertCanRefund($receipt, $session->expected_cash, $data['method'], $total);

            $return = $this->returns->createWithLines([
                'company_id'         => $companyId,
                'pos_session_id'     => $session->id,
                'pos_transaction_id' => $receipt->id,
                'return_number'      => $number,
                'date'               => now(),
                'method'             => $data['method'],
                'tax'                => $tax,
                'total'              => $total,
                'notes'              => $data['notes'] ?? null,
            ], $lines);

            foreach ($lines as $line) {
                $this->stock->receive($line['product_id'], $session->warehouse_id, $line['qty'], $line['cost_total'], now()->toDateString(), $companyId);
            }

            if ($data['method'] === 'cash') {
                $this->returns->takeFromDrawer($session, $total);
            }

            $entry = $this->accounting->postAmounts([
                '4030' => $net, '2050' => $tax, PosService::MONEY_ACCOUNTS[$data['method']] => -$total,
                '1030' => $cost, '5010' => -$cost,
            ], [
                'date'         => now()->toDateString(),
                'reference'    => $number,
                'description'  => "POS return — {$receipt->transaction_number}",
                'type'         => 'pos',
                'source_type'  => 'pos_return',
                'source_id'    => $return->id,
                'warehouse_id' => $receipt->session->warehouse_id, // the branch that made the sale
            ], $companyId);

            return $this->returns->update($return, ['journal_entry_id' => $entry?->id]);
        });
    }

    /** The customer takes the goods again and gives the money back, while the session that paid it is still open. */
    public function cancel(int $id): PosReturn
    {
        return DB::transaction(function () use ($id) {
            $return  = $this->returns->lock($id);
            $session = $this->returns->lockSession($return->pos_session_id);
            $this->assertCanCancel($return, $session);

            foreach ($return->lines as $line) {
                $this->reservations->assertFree($line->product_id, $session->warehouse_id, $line->qty, 'status');
                $this->stock->takeBack($line->product_id, $session->warehouse_id, $line->qty, $line->cost_total,
                    now()->toDateString(), $return->company_id,
                    __('Some of the returned goods have already left the warehouse, so this return cannot be cancelled.'));
            }

            if ($return->method === 'cash') {
                $this->returns->takeFromDrawer($session, -$return->total);
            }
            if ($return->journal_entry_id) {
                $this->accounting->reverseEntry($return->journal_entry_id, now()->toDateString());
            }

            return $this->returns->update($return, ['cancelled_on' => now()->toDateString()]);
        });
    }

    private function assertCanCancel(PosReturn $return, PosSession $session): void
    {
        $error = match (true) {
            $return->cancelled_on !== null => __('This return is already cancelled.'),
            // That drawer was already counted.
            $session->status !== 'open'    => __('The session of this return is closed. Sell the goods again instead.'),
            $return->journal_entry_id && $this->bank->lockIsMatched($return->journal_entry_id)
                => __('This amount is matched with a bank statement. Undo the match first.'),
            default => null,
        };

        if ($error) {
            throw ValidationException::withMessages(['status' => $error]);
        }
    }

    private function assertCanRefund(PosTransaction $receipt, int $drawer, string $method, int $total): void
    {
        if ($method === 'cash' && $total > $drawer) {
            throw ValidationException::withMessages(['method' => __('There is not enough cash in the drawer for this refund.')]);
        }

        $onCard = $receipt->payments->where('method', 'card')->sum('amount') - $receipt->returns->where('method', 'card')->sum('total');
        if ($method === 'card' && $total > $onCard) {
            throw ValidationException::withMessages(['method' => __('The refund is more than what was paid by card on this receipt.')]);
        }
    }

    private function returnLine(PosTransaction $receipt, array $input): array
    {
        $line = $receipt->lines->find($input['pos_transaction_line_id'])
            ?? throw ValidationException::withMessages(['lines' => __('A selected line is not on this receipt.')]);

        $returned = (int) $line->returnLines->sum('qty');
        $left     = $line->qty - $returned;

        if ($input['qty'] > $left) {
            throw ValidationException::withMessages(['lines' => __('Only :count of :product can still be returned.', ['count' => $left, 'product' => $line->product?->name])]);
        }

        return [
            'pos_transaction_line_id' => $line->id,
            'product_id'              => $line->product_id,
            'qty'                     => $input['qty'],
            'total'                   => MoneyHelper::share($line->total, $line->qty, $returned, (int) $line->returnLines->sum('total'), $input['qty']),
            'tax'                     => MoneyHelper::share($line->tax, $line->qty, $returned, (int) $line->returnLines->sum('tax'), $input['qty']),
            'cost_total'              => MoneyHelper::share($line->cost_total, $line->qty, $returned, (int) $line->returnLines->sum('cost_total'), $input['qty']),
        ];
    }
}

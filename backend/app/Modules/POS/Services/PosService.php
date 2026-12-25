<?php

namespace App\Modules\POS\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Models\User;
use App\Modules\Accounting\Services\AccountingService;
use App\Modules\Inventory\Models\Product;
use App\Modules\Inventory\Models\StockLayer;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Services\ProductTaxService;
use App\Modules\Inventory\Services\StockReturnService;
use App\Modules\Manufacturing\Services\ReservationService;
use App\Modules\POS\Models\PosPayment;
use App\Modules\POS\Models\PosTransaction;
use App\Modules\POS\Models\PosTransactionLine;
use App\Modules\POS\Repositories\Interfaces\PosSessionRepositoryInterface;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PosService extends BaseService
{
    /** Where the money of each payment method goes: the drawer, or the bank for cards. */
    public const MONEY_ACCOUNTS = ['cash' => '1010', 'card' => '1015'];

    public function __construct(
        private readonly PosSessionRepositoryInterface $sessions,
        private readonly StockReturnService $stock,
        private readonly ProductTaxService $taxes,
        private readonly AccountingService $accounting,
        private readonly ReservationService $reservations,
    ) {}

    // ── Sessions ──────────────────────────────────────────────────────────────

    public function listSessions(array $filters = []): LengthAwarePaginator
    {
        return $this->sessions->list($filters);
    }

    public function currentSession(int $userId)
    {
        return $this->sessions->activeForUser($userId);
    }

    public function openSession(int $userId, int $companyId, int $openingFloat, int $warehouseId)
    {
        $existing = $this->sessions->activeForUser($userId);

        if ($existing) {
            throw ValidationException::withMessages([
                'session' => __('You already have an open POS session.'),
            ]);
        }

        return $this->sessions->create([
            'company_id'    => $companyId,
            'warehouse_id'  => $warehouseId,
            'opened_by'     => $userId,
            'opened_at'     => now(),
            'opening_float' => $openingFloat,
            'expected_cash' => $openingFloat,
            'status'        => 'open',
        ]);
    }

    public function closeSession(int $sessionId, int $closedBy, int $actualCash)
    {
        $session = $this->sessions->findOrFail($sessionId);

        if ($session->status === 'closed') {
            throw ValidationException::withMessages(['status' => __('Session is already closed.')]);
        }

        return $this->sessions->update($session, [
            'closed_by'  => $closedBy,
            'closed_at'  => now(),
            'actual_cash' => $actualCash,
            'status'     => 'closed',
        ]);
    }

    /** The Z-report of a session. Cashiers see their own; others need to manage sessions. */
    public function sessionReport(int $sessionId, User $user): array
    {
        $session = $this->sessions->findOrFail($sessionId);

        if ($session->opened_by !== $user->id && ! $user->can('manage-pos-sessions')) {
            throw new AuthorizationException(__('This session belongs to another cashier.'));
        }

        return ['session' => $session] + $this->sessions->totals($sessionId);
    }

    // ── Transactions ──────────────────────────────────────────────────────────

    public function listTransactions(int $sessionId): \Illuminate\Database\Eloquent\Collection
    {
        return PosTransaction::where('pos_session_id', $sessionId)
            ->with(['lines.product', 'payments', 'returns'])
            ->orderByDesc('date')
            ->get();
    }

    public function getTransaction(int $id): PosTransaction
    {
        return PosTransaction::with(['lines.product', 'payments', 'session.openedBy'])->findOrFail($id);
    }

    public function createTransaction(array $data, int $companyId): PosTransaction
    {
        return DB::transaction(function () use ($data, $companyId) {
            $session = $this->sessions->findOrFail($data['pos_session_id']);

            if ($session->status !== 'open') {
                throw ValidationException::withMessages([
                    'pos_session_id' => __('POS session is not open.'),
                ]);
            }

            $warehouseId = $session->warehouse_id;

            $lines    = $this->priceLines($data['lines'], $data['discount'] ?? 0, $companyId);
            $discount = array_sum(array_column($lines, 'discount'));
            $net      = array_sum(array_column($lines, 'total'));
            $tax      = array_sum(array_column($lines, 'tax'));
            $total    = $net + $tax;

            // Validate payments cover total
            $totalPaid = (int) array_sum(array_column($data['payments'], 'amount'));
            if ($totalPaid < $total) {
                throw ValidationException::withMessages([
                    'payments' => __('The total paid (:paid) is less than the sale total (:total).', ['paid' => MoneyHelper::format($totalPaid), 'total' => MoneyHelper::format($total)]),
                ]);
            }

            $transaction = PosTransaction::create([
                'company_id'         => $companyId,
                'pos_session_id'     => $session->id,
                'transaction_number' => $this->nextTransactionNumber(),
                'date'               => now(),
                'subtotal'           => $net + $discount,
                'discount'           => $discount,
                'tax'                => $tax,
                'total'              => $total,
                'status'             => 'completed',
            ]);

            $totalCogs = 0;

            foreach ($lines as $line) {
                $cogs = $this->fifoDeduct($companyId, $line['product_id'], $warehouseId, $line['qty']);
                $costPerUnit = $line['qty'] > 0 ? intdiv($cogs, $line['qty']) : 0;

                PosTransactionLine::create([
                    'company_id'         => $companyId,
                    'pos_transaction_id' => $transaction->id,
                    'product_id'         => $line['product_id'],
                    'qty'                => $line['qty'],
                    'unit_price'         => $line['unit_price'],
                    'cost_per_unit'      => $costPerUnit,
                    'cost_total'         => $cogs,
                    'discount'           => $line['discount'],
                    'total'              => $line['total'],
                    'tax_rate'           => $line['tax_rate'],
                    'tax'                => $line['tax'],
                ]);

                $totalCogs += $cogs;
            }

            // Change is handed back from the cash drawer, so cash payments are
            // stored net of change: the session only expects the cash it keeps.
            $change = $totalPaid - $total;
            $cashTendered = (int) collect($data['payments'])->where('method', 'cash')->sum('amount');
            if ($change > $cashTendered) {
                throw ValidationException::withMessages([
                    'payments' => __('Card payment cannot be more than the amount due.'),
                ]);
            }

            $cashReceived = 0;
            foreach ($data['payments'] as $payment) {
                $amount = (int) $payment['amount'];
                if ($payment['method'] === 'cash' && $change > 0) {
                    $applied = min($change, $amount);
                    $amount -= $applied;
                    $change -= $applied;
                }
                if ($amount <= 0) {
                    continue;
                }
                PosPayment::create([
                    'company_id'         => $companyId,
                    'pos_transaction_id' => $transaction->id,
                    'method'             => $payment['method'],
                    'amount'             => $amount,
                ]);
                if ($payment['method'] === 'cash') {
                    $cashReceived += $amount;
                }
            }

            // Update session expected_cash
            if ($cashReceived > 0) {
                $session->increment('expected_cash', $cashReceived);
            }

            $this->journalForSale($transaction, $cashReceived, $totalCogs);

            return $transaction->load(['lines.product', 'payments']);
        });
    }

    public function voidTransaction(int $id, int $companyId): PosTransaction
    {
        return DB::transaction(function () use ($id, $companyId) {
            $transaction = $this->getTransaction($id);

            if ($transaction->status === 'voided') {
                throw ValidationException::withMessages(['status' => __('Transaction is already voided.')]);
            }

            $session = $this->sessions->findOrFail($transaction->pos_session_id);

            // That drawer was already counted, so the money has to come from the one open now.
            if ($session->status !== 'open') {
                throw ValidationException::withMessages(['status' => __('The session of this sale is closed. Make a return instead.')]);
            }
            if ($transaction->returns()->exists()) {
                throw ValidationException::withMessages(['status' => __('Some of this sale was returned. Return the rest instead of voiding it.')]);
            }

            // Restore stock at exactly what it cost
            foreach ($transaction->lines as $line) {
                $this->stock->receive($line->product_id, $session->warehouse_id, $line->qty, $line->cost_total, now()->toDateString(), $companyId);
            }

            // Reverse cash in session expected_cash
            $cashPaid = $transaction->payments->where('method', 'cash')->sum('amount');
            if ($cashPaid > $session->expected_cash) {
                throw ValidationException::withMessages(['status' => __('There is not enough cash in the drawer to void this sale.')]);
            }
            if ($cashPaid > 0) {
                $session->decrement('expected_cash', $cashPaid);
            }

            $this->accounting->reverseSource('pos_transaction', $transaction->id, now()->toDateString());

            $transaction->update(['status' => 'voided']);

            return $transaction->fresh(['lines.product', 'payments']);
        });
    }

    // ── FIFO helpers ──────────────────────────────────────────────────────────

    private function fifoDeduct(int $companyId, int $productId, int $warehouseId, int $qty): int
    {
        $available = (int) StockLayer::where('product_id', $productId)
            ->where('warehouse_id', $warehouseId)
            ->sum('qty_remaining');

        if ($available < $qty) {
            throw ValidationException::withMessages([
                'lines' => __('Not enough stock of :product. Available: :available.', ['product' => Product::find($productId)?->name ?? "#{$productId}", 'available' => $available]),
            ]);
        }

        $this->reservations->assertFree($productId, $warehouseId, $qty, 'lines');

        $remaining = $qty;
        $totalCost = 0;

        $layers = StockLayer::where('product_id', $productId)
            ->where('warehouse_id', $warehouseId)
            ->where('qty_remaining', '>', 0)
            ->orderBy('date')
            ->orderBy('id')
            ->get();

        foreach ($layers as $layer) {
            if ($remaining <= 0) {
                break;
            }
            $take       = min($remaining, $layer->qty_remaining);
            $totalCost += $take * $layer->cost_per_unit;
            $layer->decrement('qty_remaining', $take);
            $remaining -= $take;
        }

        StockMovement::create([
            'company_id'    => $companyId,
            'product_id'    => $productId,
            'warehouse_id'  => $warehouseId,
            'type'          => 'out',
            'qty'           => $qty,
            'cost_per_unit' => $qty > 0 ? intdiv($totalCost, $qty) : 0,
            'date'          => now()->toDateString(),
        ]);

        return $totalCost;
    }

    // ── Transaction numbering ─────────────────────────────────────────────────

    private function nextTransactionNumber(): string
    {
        $count = PosTransaction::withTrashed()
                ->whereDate('created_at', today())
                ->count() + 1;
        return 'TXN-' . now()->format('Ymd') . '-' . str_pad($count, 4, '0', STR_PAD_LEFT);
    }

    // ── Prices and entries ────────────────────────────────────────────────────

    /**
     * Shares the discount on the sale between the lines by their value, so that VAT and later returns
     * are based on what was really paid for each product.
     */
    private function priceLines(array $lines, int $saleDiscount, int $companyId): array
    {
        foreach ($lines as &$line) {
            $line['discount'] ??= 0;
            $line['total']      = $line['qty'] * $line['unit_price'] - $line['discount'];

            if ($line['total'] < 0) {
                throw ValidationException::withMessages(['lines' => __('A discount cannot be more than the price of its line.')]);
            }
        }
        unset($line);

        $value = array_sum(array_column($lines, 'total'));
        if ($saleDiscount > $value) {
            throw ValidationException::withMessages(['discount' => __('The discount cannot be more than the sale.')]);
        }

        $seen = 0;
        foreach ($lines as &$line) {
            $before = $seen;
            $seen  += $line['total'];
            // Rounding on the running total makes the shares add up to the discount.
            $share  = $value ? intdiv($saleDiscount * $seen, $value) - intdiv($saleDiscount * $before, $value) : 0;
            $line['discount'] += $share;
            $line['total']    -= $share;
        }
        unset($line);

        return $this->taxes->addTo($lines, $companyId);
    }

    /** One entry for the money and one for the goods. $cash is what stayed in the drawer; the rest was paid by card. */
    private function journalForSale(PosTransaction $sale, int $cash, int $cogs): void
    {
        $entry = [
            'date'         => now()->toDateString(),
            'type'         => 'pos',
            'source_type'  => 'pos_transaction',
            'source_id'    => $sale->id,
            'warehouse_id' => $sale->session->warehouse_id,
        ];

        $this->accounting->postAmounts([
            self::MONEY_ACCOUNTS['cash'] => $cash,
            self::MONEY_ACCOUNTS['card'] => $sale->total - $cash,
            '4020' => $sale->tax - $sale->total,
            '2050' => -$sale->tax,
        ], $entry + ['reference' => "POS-TXN-{$sale->id}", 'description' => 'POS sale'], $sale->company_id);

        $this->accounting->postAmounts(
            ['5010' => $cogs, '1030' => -$cogs],
            $entry + ['reference' => "POS-COGS-{$sale->id}", 'description' => 'POS cost of goods sold'], $sale->company_id,
        );
    }
}

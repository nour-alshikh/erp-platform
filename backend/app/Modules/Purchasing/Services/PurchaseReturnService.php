<?php

namespace App\Modules\Purchasing\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Modules\Accounting\Models\ReturnNote;
use App\Modules\Accounting\Repositories\Interfaces\VoucherRepositoryInterface;
use App\Modules\Accounting\Services\ReturnNoteService;
use App\Modules\Inventory\Services\StockReturnService;
use App\Modules\Manufacturing\Services\ReservationService;
use App\Modules\Purchasing\Models\GoodsReceivedNote;
use App\Modules\Purchasing\Repositories\Interfaces\GrnRepositoryInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Sends goods from a confirmed GRN back to the vendor with a debit note. */
class PurchaseReturnService extends BaseService
{
    public function __construct(
        private readonly GrnRepositoryInterface $grns,
        private readonly VoucherRepositoryInterface $documents,
        private readonly ReturnNoteService $notes,
        private readonly StockReturnService $stock,
        private readonly ReservationService $reservations,
    ) {}

    public function create(array $data, int $companyId): ReturnNote
    {
        return DB::transaction(function () use ($data, $companyId) {
            // The company lock inside makes returns wait for each other, so the quantities read next are current.
            $number = $this->notes->nextNumber('debit', $data['date'], $companyId);
            $grn    = $this->grns->findOrFail($data['grn_id']);

            if ($grn->status !== 'confirmed' || ! $grn->vendorBill) {
                throw ValidationException::withMessages(['grn_id' => __('Only confirmed goods received can be returned.')]);
            }
            if ($data['date'] < $grn->date->toDateString()) {
                throw ValidationException::withMessages(['date' => __('The return date cannot be before the goods were received.')]);
            }

            $bill  = $this->documents->lockDocument('vendor', $grn->vendorBill->id);
            $lines = [];

            foreach ($data['lines'] as $input) {
                $lines[] = $line = $this->returnLine($grn, $input);
                $this->reservations->assertFree($line['product_id'], $grn->warehouse_id, $line['qty'], 'lines');
                $this->stock->sendBack($line['product_id'], $grn->warehouse_id, $line['qty'],
                    intdiv($line['cost_total'], $line['qty']), $data['date'], $companyId);
            }

            return $this->notes->create([
                'type'         => 'debit',
                'number'       => $number,
                'date'         => $data['date'],
                'warehouse_id' => $grn->warehouse_id,
                'notes'        => $data['notes'] ?? null,
            ], $bill, $lines, $companyId);
        });
    }

    /** The goods stay with us after all, at what they cost. */
    public function cancel(int $id): ReturnNote
    {
        return DB::transaction(function () use ($id) {
            $note = $this->notes->cancel('debit', $id);

            foreach ($note->lines as $line) {
                $this->stock->receive($line->product_id, $note->warehouse_id, $line->qty, $line->cost_total,
                    $note->cancelled_on->toDateString(), $note->company_id);
            }

            return $note;
        });
    }

    private function returnLine(GoodsReceivedNote $grn, array $input): array
    {
        $line = $grn->lines->find($input['grn_line_id'])
            ?? throw ValidationException::withMessages(['lines' => __('A selected line is not on this delivery.')]);

        $returned = (int) $line->returnLines->sum('qty');
        $left     = $line->qty_received - $returned;

        if ($input['qty'] > $left) {
            throw ValidationException::withMessages(['lines' => __('Only :count of :product can still be returned.', ['count' => $left, 'product' => $line->product?->name])]);
        }

        return [
            'grn_line_id' => $line->id,
            'product_id'  => $line->product_id,
            'qty'         => $input['qty'],
            'total'       => $input['qty'] * $line->unit_cost,
            'tax'         => MoneyHelper::share($line->tax, $line->qty_received, $returned, (int) $line->returnLines->sum('tax'), $input['qty']),
            'cost_total'  => $input['qty'] * MoneyHelper::convert($line->unit_cost, $grn->exchange_rate),
        ];
    }
}

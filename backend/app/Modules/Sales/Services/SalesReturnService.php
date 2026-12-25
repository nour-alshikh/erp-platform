<?php

namespace App\Modules\Sales\Services;

use App\Base\BaseService;
use App\Helpers\MoneyHelper;
use App\Modules\Accounting\Models\ReturnNote;
use App\Modules\Accounting\Repositories\Interfaces\VoucherRepositoryInterface;
use App\Modules\Accounting\Services\AccountingService;
use App\Modules\Accounting\Services\ReturnNoteService;
use App\Modules\Inventory\Services\StockReturnService;
use App\Modules\Manufacturing\Services\ReservationService;
use App\Modules\Sales\Models\Invoice;
use App\Modules\Sales\Repositories\Interfaces\InvoiceRepositoryInterface;
use App\Modules\Sales\Repositories\Interfaces\SalesOrderRepositoryInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Undoes a confirmed invoice: some of its goods with a credit note, or all of it by cancelling. */
class SalesReturnService extends BaseService
{
    public function __construct(
        private readonly InvoiceRepositoryInterface $invoices,
        private readonly SalesOrderRepositoryInterface $orders,
        private readonly VoucherRepositoryInterface $parties,
        private readonly ReturnNoteService $notes,
        private readonly StockReturnService $stock,
        private readonly AccountingService $accounting,
        private readonly ReservationService $reservations,
    ) {}

    public function create(array $data, int $companyId): ReturnNote
    {
        return DB::transaction(function () use ($data, $companyId) {
            $number  = $this->notes->nextNumber('credit', $data['date'], $companyId);
            $invoice = $this->invoices->lock($data['invoice_id']);
            $this->assertCanReturn($invoice, $data['date']);

            $lines = array_map(fn (array $line) => $this->returnLine($invoice, $line), $data['lines']);

            foreach ($lines as $line) {
                $this->stock->receive($line['product_id'], $data['warehouse_id'], $line['qty'], $line['cost_total'], $data['date'], $companyId);
            }

            return $this->notes->create([
                'type'         => 'credit',
                'number'       => $number,
                'date'         => $data['date'],
                'warehouse_id' => $data['warehouse_id'],
                'notes'        => $data['notes'] ?? null,
            ], $invoice, $lines, $companyId);
        });
    }

    /** The customer takes the goods again, so they must still be in the warehouse they came back to. */
    public function cancel(int $id): ReturnNote
    {
        return DB::transaction(function () use ($id) {
            $note = $this->notes->cancel('credit', $id);

            foreach ($note->lines as $line) {
                $this->reservations->assertFree($line->product_id, $note->warehouse_id, $line->qty, 'status');
                $this->stock->takeBack($line->product_id, $note->warehouse_id, $line->qty, $line->cost_total,
                    $note->cancelled_on->toDateString(), $note->company_id,
                    __('Some of the returned goods have already left the warehouse, so this return cannot be cancelled.'));
            }

            return $note;
        });
    }

    /** Reverses the invoice's entries and puts the goods back. The invoice stays, marked as cancelled. */
    public function cancelInvoice(int $id, ?int $warehouseId): Invoice
    {
        return DB::transaction(function () use ($id, $warehouseId) {
            $invoice     = $this->invoices->lock($id);
            $warehouseId = $warehouseId ?? $invoice->warehouse_id;
            $this->assertCanCancel($invoice, $warehouseId);

            $date = max(now()->toDateString(), $invoice->date->toDateString());
            $this->accounting->reverseSource('invoice', $invoice->id, $date);

            foreach ($invoice->lines as $line) {
                $this->stock->receive($line->product_id, $warehouseId, $line->qty, $line->cost_total, $date, $invoice->company_id);
            }

            $this->parties->changePartyBalance($this->parties->findParty('customer', $invoice->customer_id), -$invoice->base_total);
            $this->invoices->update($invoice, ['status' => 'cancelled', 'cancelled_on' => $date]);

            if ($invoice->salesOrder) {
                $this->orders->update($invoice->salesOrder, ['status' => 'confirmed']);
            }

            return $this->invoices->findOrFail($invoice->id);
        });
    }

    private function assertCanReturn(Invoice $invoice, string $date): void
    {
        $error = match (true) {
            $invoice->is_opening => ['invoice_id' => __('Opening invoices have no products to return.')],
            ! in_array($invoice->status, ['unpaid', 'partial', 'paid'], true)
                => ['invoice_id' => __('Only confirmed invoices can have returns.')],
            $date < $invoice->date->toDateString() => ['date' => __('The return date cannot be before the invoice date.')],
            default => null,
        };

        if ($error) {
            throw ValidationException::withMessages($error);
        }
    }

    private function assertCanCancel(Invoice $invoice, ?int $warehouseId): void
    {
        $error = match (true) {
            $invoice->is_opening => ['status' => __('Opening invoices cannot be cancelled.')],
            $invoice->status === 'draft' => ['status' => __('Only confirmed invoices can be cancelled.')],
            $invoice->status === 'cancelled' => ['status' => __('This invoice is already cancelled.')],
            $invoice->returnNotes()->exists() => ['status' => __('This invoice has returns. Return the rest of the goods instead of cancelling it.')],
            $invoice->paid_amount > 0 => ['status' => __('This invoice has payments. Cancel their vouchers first.')],
            $invoice->credited_amount > 0 => ['status' => __('Credit from a return was used on this invoice. Return its goods instead of cancelling it.')],
            ! $warehouseId => ['warehouse_id' => __('Choose the warehouse the goods go back to.')],
            default => null,
        };

        if ($error) {
            throw ValidationException::withMessages($error);
        }
    }

    private function returnLine(Invoice $invoice, array $input): array
    {
        $line = $invoice->lines->find($input['invoice_line_id'])
            ?? throw ValidationException::withMessages(['lines' => __('A selected line is not on this invoice.')]);

        $returned = (int) $line->returnLines->sum('qty');
        $left     = $line->qty - $returned;

        if ($input['qty'] > $left) {
            throw ValidationException::withMessages(['lines' => __('Only :count of :product can still be returned.', ['count' => $left, 'product' => $line->product?->name])]);
        }

        return [
            'invoice_line_id' => $line->id,
            'product_id'      => $line->product_id,
            'qty'             => $input['qty'],
            'total'           => MoneyHelper::share($line->total, $line->qty, $returned, (int) $line->returnLines->sum('total'), $input['qty']),
            'tax'             => MoneyHelper::share($line->tax, $line->qty, $returned, (int) $line->returnLines->sum('tax'), $input['qty']),
            'cost_total'      => MoneyHelper::share($line->cost_total, $line->qty, $returned, (int) $line->returnLines->sum('cost_total'), $input['qty']),
        ];
    }
}

<?php

namespace App\Modules\Documents\Services;

use App\Helpers\AmountInWords;
use App\Helpers\BuiltinText;
use App\Helpers\MoneyHelper;
use App\Models\Company;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Documents\Models\DocumentFile;
use App\Modules\Documents\Repositories\Interfaces\DocumentFileRepositoryInterface;
use App\Modules\HR\Models\PayrollItem;
use App\Modules\HR\Models\PayrollRun;
use App\Modules\Purchasing\Models\PurchaseOrder;
use App\Modules\Sales\Models\Invoice;
use App\Modules\Sales\Models\Quotation;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;

/** What is written on each printed document, in the shape resources/views/pdf/document.blade.php expects. */
class DocumentContent
{
    private const METHODS = ['cash' => 'Cash', 'bank' => 'Bank transfer', 'cheque' => 'Cheque', 'card' => 'Card'];

    /** Calculated payroll items are stored in English, so they are named again here. */
    private const PAYROLL = [
        'base' => 'Base salary', 'absence' => 'Absence', 'insurance' => 'Social insurance', 'tax' => 'Payroll tax', 'advance' => 'Advance repayment',
    ];

    public function __construct(private readonly DocumentFileRepositoryInterface $files) {}

    public function of(DocumentFile $file, Company $company): array
    {
        $source = $this->files->source($file);

        return match ($file->type) {
            'invoice'        => $this->invoice($source, $company),
            'quotation'      => $this->quotation($source, $company),
            'purchase_order' => $this->purchaseOrder($source, $company),
            'voucher'        => $this->voucher($source, $company),
            'payslip'        => $this->payslip($source, $this->files->payslipItems($file), $company),
        } + ['party' => null, 'details' => [], 'columns' => [], 'rows' => [], 'totals' => [], 'amount' => null, 'words' => null, 'notes' => null, 'stamp' => null, 'signatures' => []];
    }

    private function invoice(Invoice $invoice, Company $company): array
    {
        $currency = $invoice->currency ?? $company->currency;
        $totals = [
            [__('Subtotal'), $this->money($invoice->subtotal)],
            [__('VAT'), $this->money($invoice->tax)],
            [__('Total'), $this->money($invoice->total, $currency), true],
        ];
        if ($invoice->status !== 'draft' && $invoice->status !== 'cancelled') {
            if ($invoice->credited_amount) {
                $totals[] = [__('Returns'), $this->money($invoice->credited_amount)];
            }
            $totals[] = [__('Paid'), $this->money($invoice->paid_amount)];
            $totals[] = [__('Balance due'), $this->money($invoice->balance_due, $currency), true];
        }

        return [
            'file'    => $invoice->invoice_number,
            'title'   => __($invoice->tax > 0 && $company->tax_number ? 'Tax invoice' : 'Invoice'),
            'number'  => $invoice->invoice_number,
            'party'   => $this->party(__('Bill to'), $invoice->customer),
            'details' => $this->details([
                [__('Date'), $this->date($invoice->date)],
                [__('Due date'), $this->date($invoice->due_date)],
                [__('Exchange rate'), $this->rate($invoice, $company)],
            ]),
            'totals'  => $totals,
            'words'   => $this->words($invoice->total, $currency),
            'stamp'   => match ($invoice->status) {
                'draft'     => __('Draft'),
                'cancelled' => __('Cancelled'),
                'paid'      => __('Paid'),
                default     => null,
            },
        ] + $this->lines($invoice->lines, 'unit_price');
    }

    private function quotation(Quotation $quotation, Company $company): array
    {
        $currency = $quotation->currency ?? $company->currency;
        return [
            'file'    => "QT-{$quotation->id}",
            'title'   => __('Quotation'),
            'number'  => "QT-{$quotation->id}",
            'party'   => $this->party(__('Prepared for'), $quotation->customer),
            'details' => $this->details([
                [__('Date'), $this->date($quotation->date)],
                [__('Valid until'), $this->date($quotation->valid_until)],
            ]),
            'totals'  => [
                [__('Subtotal'), $this->money($quotation->subtotal)],
                [__('VAT'), $this->money($quotation->tax)],
                [__('Total'), $this->money($quotation->total, $currency), true],
            ],
            'words'   => $this->words($quotation->total, $currency),
            'notes'   => $quotation->notes,
        ] + $this->lines($quotation->lines, 'unit_price');
    }

    private function purchaseOrder(PurchaseOrder $order, Company $company): array
    {
        $currency = $order->currency ?? $company->currency;
        return [
            'file'       => "PO-{$order->id}",
            'title'      => __('Purchase order'),
            'number'     => "PO-{$order->id}",
            'party'      => $this->party(__('Vendor'), $order->vendor),
            'details'    => $this->details([[__('Date'), $this->date($order->date)]]),
            'totals'     => [
                [__('Subtotal'), $this->money($order->total - $order->tax)],
                [__('VAT'), $this->money($order->tax)],
                [__('Total'), $this->money($order->total, $currency), true],
            ],
            'words'      => $this->words($order->total, $currency),
            'notes'      => $order->notes,
            'stamp'      => $order->status === 'draft' ? __('Draft') : null,
            'signatures' => [__('Prepared by'), __('Approved by')],
        ] + $this->lines($order->lines, 'unit_cost');
    }

    private function voucher(Voucher $voucher, Company $company): array
    {
        $currency = $voucher->currency ?? $company->currency;
        $receipt = $voucher->type === 'receipt';
        $rows    = $voucher->allocations
            ->map(fn ($a) => [$a->invoice?->invoice_number ?? $a->vendorBill?->bill_number ?? '—', $this->money($a->amount)])->all();
        if ($voucher->unallocated > 0) {
            $rows[] = [__('Advance'), $this->money($voucher->unallocated)];
        }

        return [
            'file'       => $voucher->number,
            'title'      => __($receipt ? 'Receipt voucher' : 'Payment voucher'),
            'number'     => $voucher->number,
            'details'    => $this->details([
                [__('Date'), $this->date($voucher->date)],
                [__($receipt ? 'Received from' : 'Paid to'), $voucher->party?->name],
                [__('Account'), $voucher->counterAccount ? "{$voucher->counterAccount->code} · ".BuiltinText::translate($voucher->counterAccount->name) : null],
                [__('Refund for return'), $voucher->returnNote?->number],
                [__('Exchange rate'), $this->rate($voucher, $company)],
                [__('Payment method'), __(self::METHODS[$voucher->method] ?? $voucher->method)],
                [__('Reference'), self::code($voucher->reference)],
                [__($receipt ? 'Received into' : 'Paid from'), BuiltinText::translate($voucher->cashAccount?->name)],
            ]),
            'amount'     => $this->money($voucher->amount, $currency),
            'words'      => $this->words($voucher->amount, $currency),
            'columns'    => $rows ? [[__($receipt ? 'Invoice' : 'Bill'), 'start'], [__('Amount'), 'end']] : [],
            'rows'       => $rows,
            'notes'      => $voucher->notes,
            'stamp'      => $voucher->status === 'cancelled' ? __('Cancelled') : null,
            'signatures' => $receipt ? [__('Received by'), __('Paid by')] : [__('Approved by'), __('Received by')],
        ];
    }

    private function payslip(PayrollRun $run, Collection $items, Company $company): array
    {
        $employee   = $items->first()->employee;
        $earnings   = (int) $items->where('type', 'earning')->sum('amount');
        $deductions = (int) $items->where('type', 'deduction')->sum('amount');
        $net        = $earnings - $deductions;

        return [
            'file'       => sprintf('payslip-%04d-%02d-%s', $run->year, $run->month, $employee->name),
            'title'      => __('Payslip'),
            'number'     => Carbon::create($run->year, $run->month, 1)->locale(app()->getLocale())->translatedFormat('F').' '.$this->digits((string) $run->year),
            'details'    => $this->details([
                [__('Employee'), $employee->name],
                [__('National ID'), self::code($employee->national_id)],
                [__('Department'), $employee->department?->name],
                [__('Position'), $employee->position?->name],
            ]),
            'columns'    => [[__('Item'), 'start'], [__('Earnings'), 'end'], [__('Deductions'), 'end']],
            'rows'       => $items->filter(fn (PayrollItem $item) => $item->amount > 0)->map(fn (PayrollItem $item) => [
                $this->payrollItem($item),
                $item->type === 'earning' ? $this->money($item->amount) : '',
                $item->type === 'deduction' ? $this->money($item->amount) : '',
            ])->values()->all(),
            'totals'     => [
                [__('Total earnings'), $this->money($earnings)],
                [__('Total deductions'), $this->money($deductions)],
                [__('Net salary'), $this->money($net, $company->currency), true],
            ],
            'words'      => $this->words($net, $company->currency),
            'stamp'      => $run->status === 'draft' ? __('Draft') : null,
            'signatures' => [__('Approved by'), __('Received by')],
        ];
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** The discount column is only there when a line has a discount. */
    private function lines(Collection $lines, string $price): array
    {
        $discounts = $lines->sum('discount') > 0;

        return [
            'columns' => array_values(array_filter([
                ['#', 'start'],
                [__('Product'), 'start'],
                [__('Quantity'), 'end'],
                [__($price === 'unit_cost' ? 'Unit cost' : 'Unit price'), 'end'],
                $discounts ? [__('Discount'), 'end'] : null,
                [__('VAT %'), 'end'],
                [__('Total before VAT'), 'end'],
            ])),
            'rows' => $lines->values()->map(fn (Model $line, int $i) => array_values(array_filter([
                $this->digits((string) ($i + 1)),
                (string) $line->product?->name,
                $this->digits(number_format($line->qty)),
                $this->money($line->{$price}),
                $discounts ? $this->money((int) $line->discount) : null,
                $this->digits((string) (float) $line->tax_rate),
                $this->money($line->total),
            ], fn ($cell) => $cell !== null)))->all(),
        ];
    }

    private function payrollItem(PayrollItem $item): string
    {
        if (! $item->is_auto || ! isset(self::PAYROLL[$item->category])) {
            return $item->description === PayrollItem::MANUAL[$item->category]['description'] ? __($item->description) : $item->description;
        }
        $days = $item->category === 'absence' && preg_match('/\d+/', $item->description, $match) ? $match[0] : null;

        return $days === null
            ? __(self::PAYROLL[$item->category])
            : __('Absence (:days days)', ['days' => $this->digits($days)]);
    }

    private function party(string $label, ?Model $party): ?array
    {
        return $party ? ['label' => $label, 'name' => $party->name, 'lines' => array_filter([self::code($party->phone), $party->email])] : null;
    }

    private function details(array $rows): array
    {
        return array_values(array_filter($rows, fn (array $row) => filled($row[1])));
    }

    private function money(int $cents, ?string $currency = null): string
    {
        return $this->digits(MoneyHelper::format($cents)).($currency ? " {$currency}" : '');
    }

    private function words(int $cents, string $currency): ?string
    {
        return $cents > 0 ? AmountInWords::format($cents, $currency, app()->getLocale()) : null;
    }

    /** Only on a document in another currency, for the customer's and the tax authority's books. */
    private function rate(Invoice|Voucher $document, Company $company): ?string
    {
        return $document->currency
            ? self::code($this->digits("1 {$document->currency} = ".rtrim(rtrim(number_format((float) $document->exchange_rate, 6), '0'), '.')." {$company->currency}"))
            : null;
    }

    private function date(?CarbonInterface $date): ?string
    {
        return $date ? $this->digits($date->format('d/m/Y')) : null;
    }

    /** Keeps the parts of a number such as 123-456-789 in order inside Arabic text. */
    public static function code(?string $text): ?string
    {
        return filled($text) && app()->getLocale() === 'ar' ? "\u{202A}{$text}\u{202C}" : $text;
    }

    /** Arabic documents use Arabic digits and separators, as the screens do. */
    private function digits(string $text): string
    {
        return app()->getLocale() !== 'ar' ? $text : strtr($text, [
            '0' => '٠', '1' => '١', '2' => '٢', '3' => '٣', '4' => '٤', '5' => '٥', '6' => '٦', '7' => '٧', '8' => '٨', '9' => '٩',
            ',' => '٬', '.' => '٫',
        ]);
    }
}

<?php

namespace App\Modules\Reports\Repositories;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The lines of invoices, receipts and returns together, before VAT and in the company's currency.
 * Returns count on the day the goods came back. Opening invoices have no products and are not sales of the period.
 */
class SalesReportRepository
{
    private const SUMS = 'COUNT(DISTINCT m.document) as documents, SUM(m.qty) as qty, COALESCE(SUM(m.sales), 0) as sales, COALESCE(SUM(m.returns), 0) as returns, COALESCE(SUM(m.cost), 0) as cost';

    /** Rows of id, name and the sums. Customers and products with the most sales come first. A sale without a customer has no id. */
    public function grouped(int $companyId, string $from, string $to, string $group): Collection
    {
        $query = $this->lines($companyId, $from, $to);

        if (in_array($group, ['month', 'day'], true)) {
            $period = $group === 'month' ? "DATE_FORMAT(m.date, '%Y-%m')" : 'm.date';

            return $query->groupByRaw($period)->orderByRaw($period)->selectRaw("{$period} as name, ".self::SUMS)->get();
        }

        return $query->leftJoin("{$group}s as g", 'g.id', '=', "m.{$group}_id")
            ->groupBy('g.id', 'g.name')
            ->orderByRaw('SUM(m.sales) - SUM(m.returns) DESC, g.name')
            ->selectRaw('g.id, g.name, '.self::SUMS)
            ->get();
    }

    public function total(int $companyId, string $from, string $to): object
    {
        return $this->lines($companyId, $from, $to)->selectRaw(self::SUMS)->first();
    }

    private function lines(int $companyId, string $from, string $to): Builder
    {
        $until = $to.' 23:59:59';

        $invoices = DB::table('invoice_lines as l')->join('invoices as d', 'd.id', '=', 'l.invoice_id')
            ->whereNotIn('d.status', ['draft', 'cancelled'])->where('d.is_opening', false)
            ->whereBetween('d.date', [$from, $to])
            ->selectRaw("d.date, CONCAT('invoice-', d.id) as document, d.customer_id, l.product_id, CAST(l.qty AS SIGNED) as qty,
                ROUND(l.total * d.exchange_rate) as sales, 0 as returns, CAST(l.cost_total AS SIGNED) as cost");

        $receipts = DB::table('pos_transaction_lines as l')->join('pos_transactions as d', 'd.id', '=', 'l.pos_transaction_id')
            ->where('d.status', 'completed')->whereBetween('d.date', [$from, $until])
            ->selectRaw("DATE(d.date), CONCAT('receipt-', d.id), NULL, l.product_id, CAST(l.qty AS SIGNED), l.total, 0, CAST(l.cost_total AS SIGNED)");

        $creditNotes = DB::table('return_note_lines as l')->join('return_notes as d', 'd.id', '=', 'l.return_note_id')
            ->where('d.type', 'credit')->whereNull('d.cancelled_on')->whereBetween('d.date', [$from, $to])
            ->selectRaw('d.date, NULL, d.party_id, l.product_id, -CAST(l.qty AS SIGNED), 0, ROUND(l.total * d.exchange_rate), -CAST(l.cost_total AS SIGNED)');

        $posReturns = DB::table('pos_return_lines as l')->join('pos_returns as d', 'd.id', '=', 'l.pos_return_id')
            ->whereNull('d.cancelled_on')->whereBetween('d.date', [$from, $until])
            ->selectRaw('DATE(d.date), NULL, NULL, l.product_id, -CAST(l.qty AS SIGNED), 0, l.total, -CAST(l.cost_total AS SIGNED)');

        foreach ([$invoices, $receipts, $creditNotes, $posReturns] as $lines) {
            $lines->where('d.company_id', $companyId)->whereNull('d.deleted_at')->whereNull('l.deleted_at');
        }

        return DB::query()->fromSub($invoices->unionAll($receipts)->unionAll($creditNotes)->unionAll($posReturns), 'm');
    }
}

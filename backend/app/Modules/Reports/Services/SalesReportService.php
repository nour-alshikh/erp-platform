<?php

namespace App\Modules\Reports\Services;

use App\Base\BaseService;
use App\Modules\Reports\Repositories\SalesReportRepository;

/** What was sold, what came back, and the profit on it: by customer, product, month or day. */
class SalesReportService extends BaseService
{
    public const GROUPS = ['customer', 'product', 'month', 'day'];

    public function __construct(private readonly SalesReportRepository $sales) {}

    public function report(int $companyId, string $group, string $from, string $to): array
    {
        return [
            'group'     => $group,
            'from_date' => $from,
            'to_date'   => $to,
            'rows'      => $this->sales->grouped($companyId, $from, $to, $group)->map($this->row(...))->all(),
            'total'     => $this->row($this->sales->total($companyId, $from, $to)),
        ];
    }

    private function row(object $sums): array
    {
        $net    = (int) $sums->sales - (int) $sums->returns;
        $profit = $net - (int) $sums->cost;

        return [
            'id'        => $sums->id ?? null,
            'name'      => $sums->name ?? null,
            'documents' => (int) $sums->documents,
            'qty'       => (int) $sums->qty,
            'sales'     => (int) $sums->sales,
            'returns'   => (int) $sums->returns,
            'net'       => $net,
            'cost'      => (int) $sums->cost,
            'profit'    => $profit,
            'margin'    => $net > 0 ? round($profit * 100 / $net, 1) : null,
        ];
    }
}

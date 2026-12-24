<?php

namespace Tests\Feature;

use App\Modules\Accounting\Models\BankAccount;
use App\Modules\Accounting\Models\BankStatement;
use App\Modules\Accounting\Models\JournalLine;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use PhpOffice\PhpSpreadsheet\Shared\Date;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class BankReconciliationTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    private const COLUMNS = ['date' => 0, 'description' => 1, 'reference' => 2, 'money_out' => 3, 'money_in' => 4];

    protected function setUp(): void
    {
        parent::setUp();
        $this->actAs('admin@erp.test');
    }

    // ── Accounts ──────────────────────────────────────────────────────────────

    public function test_a_new_bank_account_can_be_used_in_vouchers_and_transfers(): void
    {
        $this->assertSame(['1015'], collect($this->getJson('/api/accounting/bank-accounts')->assertOk()->json('data'))->pluck('code')->all());

        $bank = $this->postJson('/api/accounting/bank-accounts', ['name' => 'CIB', 'bank_name' => 'Commercial Bank', 'iban' => 'EG380019'])
            ->assertCreated()->assertJsonPath('data.code', '1015-2')->json('data');
        $this->postJson('/api/accounting/bank-accounts', ['name' => 'QNB'])->assertCreated()->assertJsonPath('data.code', '1015-3');

        $this->voucher('receipt', 10000, '2026-01-05');
        $this->voucher('payment', 4000, '2026-01-06', ['counter_account_id' => $bank['account_id']]);

        $balances = collect($this->getJson('/api/accounting/bank-accounts')->json('data'))->pluck('balance', 'code')->all();
        $this->assertSame(['1015' => 6000, '1015-2' => 4000, '1015-3' => 0], $balances);

        $this->putJson("/api/accounting/bank-accounts/{$bank['id']}", ['name' => 'CIB main', 'bank_name' => null])->assertOk()
            ->assertJsonPath('data.name', 'CIB main')->assertJsonPath('data.bank_name', null)->assertJsonPath('data.iban', 'EG380019');
    }

    public function test_an_account_is_linked_to_one_bank_account_and_the_cash_drawer_to_none(): void
    {
        foreach (['1010', '1015', '1020'] as $code) {
            $this->postJson('/api/accounting/bank-accounts', ['account_id' => $this->account($code)])->assertJsonValidationErrors('account_id');
        }
        $this->postJson('/api/accounting/bank-accounts', [])->assertJsonValidationErrors('name');
    }

    // ── Reading files ─────────────────────────────────────────────────────────

    public function test_the_preview_guesses_the_columns_of_english_and_arabic_files(): void
    {
        $this->preview("My Bank\nAccount 123\n\nDate,Details,Ref,Debit,Credit,Balance\n25/01/2026,Fee,,1.00,,99.00\n")
            ->assertJsonPath('data.header_row', 3)->assertJsonPath('data.columns', ['date' => 0, 'description' => 1, 'reference' => 2, 'money_out' => 3, 'money_in' => 4])
            ->assertJsonPath('data.date_order', 'dmy')->assertJsonPath('data.total_rows', 1);

        $arabic = "التاريخ;البيان;المبلغ\r\n01/25/2026;رسوم;-1.00\r\n";
        $this->preview(iconv('UTF-8', 'CP1256', $arabic))->assertJsonPath('data.columns', ['date' => 0, 'description' => 1, 'amount' => 2])
            ->assertJsonPath('data.date_order', 'mdy')->assertJsonPath('data.rows.1.1', 'رسوم');

        $this->post('/api/accounting/bank-statements/preview', ['file' => UploadedFile::fake()->createWithContent('a.pdf', 'x')], ['Accept' => 'application/json'])
            ->assertJsonValidationErrors('file');
        $this->post('/api/accounting/bank-statements/preview', ['file' => UploadedFile::fake()->createWithContent('a.xlsx', 'not excel')], ['Accept' => 'application/json'])
            ->assertJsonValidationErrors('file');
    }

    public function test_amounts_and_dates_are_read_in_the_ways_banks_write_them(): void
    {
        $rows = [
            ['05/01/2026', '"1,234.50"', 123450], ['5-1-26', '"1.234,50"', 123450], ['2026-01-05', '(50.00)', -5000],
            ['05 Jan 2026', '50.25-', -5025], ['05-Jan-26', 'EGP 50', 5000], ['20260105', '75.10 DR', -7510],
            ['٠٥/٠١/٢٠٢٦', '"١٬٢٣٤٫٥٠"', 123450], ['05/01/2026 10:30', '"1,234"', 123400], ['05/01/2026', '0.29', 29], ['05/01/2026', '1234.500', 123450],
        ];
        $csv   = "Date,Amount\n".implode("\n", array_map(fn ($r) => "$r[0],$r[1]", $rows))."\nTotal,999\n,5\n";
        $total = array_sum(array_column($rows, 2));

        $id    = $this->import($csv, '2026-01-31', $total, columns: ['date' => 0, 'amount' => 1])->assertCreated()->json('data.id');
        $lines = $this->getJson("/api/accounting/bank-statements/$id")->json('data.bank_lines');

        $this->assertSame(array_column($rows, 2), array_column($lines, 'amount'));
        $this->assertSame(['2026-01-05'], array_values(array_unique(array_column($lines, 'date'))));
    }

    public function test_excel_files_are_read_with_their_real_dates_and_numbers(): void
    {
        $book  = new Spreadsheet();
        $sheet = $book->getActiveSheet();
        $sheet->fromArray([['Date', 'Description', 'Amount'], [Date::PHPToExcel('2026-01-05'), 'Deposit', 1234.56], [Date::PHPToExcel('2026-01-06'), 'Fee', -0.29]]);
        $sheet->getStyle('A2:A3')->getNumberFormat()->setFormatCode('dd/mm/yyyy');
        $path = tempnam(sys_get_temp_dir(), 'bank');
        (new Xlsx($book))->save($path);

        $id = $this->import(file_get_contents($path), '2026-01-31', 123427, columns: ['date' => 0, 'description' => 1, 'amount' => 2], name: 'jan.xlsx')->assertCreated()->json('data.id');
        unlink($path);

        $lines = $this->getJson("/api/accounting/bank-statements/$id")->json('data.bank_lines');
        $this->assertSame([['2026-01-05', 123456], ['2026-01-06', -29]], array_map(fn ($l) => [$l['date'], $l['amount']], $lines));
    }

    // ── Importing ─────────────────────────────────────────────────────────────

    public function test_a_statement_must_add_up_and_follow_the_one_before_it(): void
    {
        $this->import($this->csv(['05/01/2026,In,,,100.00']), '2026-01-31', 9999)->assertJsonValidationErrors('closing_balance');
        $this->import($this->csv(['32/01/2026,In,,,100.00']), '2026-01-31', 10000)->assertJsonValidationErrors('file');
        $this->import($this->csv(['05/02/2026,In,,,100.00']), '2026-01-31', 10000)->assertJsonValidationErrors('to_date');
        $this->import($this->csv(['05/01/2026,In,,,100.00']), '2026-01-31', 10000, from: '2026-01-06')->assertJsonValidationErrors('file');
        $this->import($this->csv([]), '2026-01-31', 0)->assertJsonValidationErrors('file');
        $this->import($this->csv(['05/01/2026,In,,,100.00']), '2026-01-31', 10000, columns: ['date' => 0])->assertJsonValidationErrors('columns.amount');
        $this->assertSame(0, BankStatement::count());

        $first = $this->import($this->csv(['05/01/2026,In,,,100.00']), '2026-01-31', 10500, 500)->assertCreated()->json('data.id');
        $this->import($this->csv(['31/01/2026,In,,,1.00']), '2026-02-28', 10600)->assertJsonValidationErrors('file');

        // The opening balance is the closing one of January, whatever is sent.
        $second = $this->import($this->csv(['01/02/2026,Out,,5.00,']), '2026-02-28', 10000, 777)->assertCreated()
            ->assertJsonPath('data.from_date', '2026-02-01')->assertJsonPath('data.opening_balance', 10500)->json('data.id');

        $this->deleteJson("/api/accounting/bank-statements/$first")->assertJsonValidationErrors('status');
        $this->deleteJson("/api/accounting/bank-statements/$second")->assertNoContent();
        $this->deleteJson("/api/accounting/bank-statements/$first")->assertNoContent();
        $this->import($this->csv(['05/01/2026,In,,,100.00']), '2026-01-31', 10000)->assertCreated();
    }

    // ── Matching ──────────────────────────────────────────────────────────────

    public function test_sure_pairs_are_matched_on_import_and_the_rest_is_explained(): void
    {
        $this->voucher('receipt', 50000, '2025-12-20');                                   // before the first statement
        $this->voucher('payment', 7000, '2026-01-02', ['reference' => '00456789']);       // found by its cheque number, weeks later
        $this->voucher('payment', 7000, '2026-01-20');
        $this->voucher('receipt', 3000, '2026-01-10');                                    // found by amount and time
        $this->voucher('receipt', 2000, '2026-01-11');                                    // two alike: the user decides
        $this->voucher('receipt', 2000, '2026-01-12');
        $cancelled = $this->voucher('receipt', 900, now()->toDateString());
        $this->voucher('payment', 1500, '2026-01-30');                                    // not at the bank yet

        $id = $this->import($this->csv([
            '12/01/2026,Transfer,,,30.00', '12/01/2026,Transfer,,,20.00', '25/01/2026,CHQ 456789,,70.00,', '26/01/2026,Transfer,,70.00,', '31/01/2026,Bank fee,,2.50,',
        ]), '2026-01-31', 50000 + 3000 + 2000 - 14000 - 250, 50000, from: '2026-01-01')->assertCreated()->json('data.id');

        $data = $this->getJson("/api/accounting/bank-statements/$id")->assertOk()->json('data');
        $this->assertSame([true, true, false, true, true, false], array_map(fn ($l) => $l['match_id'] !== null, $data['bank_lines']));
        $this->assertExplained($data);
        $this->assertSame([4000, -1500, 1750], [$data['outstanding_in'], $data['outstanding_out'], $data['unmatched_bank']]);

        // Matching posts nothing.
        $this->assertSame(0, JournalLine::whereHas('journalEntry', fn ($q) => $q->where('source_type', 'like', 'bank%'))->count());
        $this->assertNotNull($cancelled);
    }

    public function test_lines_are_matched_by_hand_only_when_both_sides_have_the_same_total(): void
    {
        $this->voucher('receipt', 6000, '2026-01-05');
        $this->voucher('receipt', 4000, '2026-01-06');
        $id = $this->import($this->csv(['07/01/2026,Deposit,,,100.00']), '2026-01-31', 10000)->json('data.id');
        [$bank, $books] = $this->openLines($id);

        $this->match($id, $bank, [$books[0]])->assertJsonValidationErrors('lines');
        $matchId = $this->match($id, $bank, $books)->assertOk()->assertJsonPath('data.outstanding_in', 0)->json('data.bank_lines.0.match_id');
        $this->match($id, $bank, $books)->assertJsonValidationErrors('lines');

        $this->deleteJson("/api/accounting/bank-matches/$matchId")->assertOk()->assertJsonPath('data.outstanding_in', 10000);
        $this->deleteJson("/api/accounting/bank-matches/$matchId")->assertNotFound();
        $this->assertSame([$bank, $books], $this->openLines($id));
        $this->match($id, [], [])->assertJsonValidationErrors('bank_line_ids');
    }

    public function test_a_line_only_the_bank_knows_gets_a_voucher(): void
    {
        $customer = $this->createCustomer();
        $id = $this->import($this->csv(['31/01/2026,Bank fee,F-1,2.50,', '31/01/2026,Transfer from customer,,,40.00']), '2026-01-31', 3750)->json('data.id');
        [$bank] = $this->openLines($id);
        $rent = $this->account('5030');

        $voucher = $this->postJson("/api/accounting/bank-statements/$id/vouchers", ['line_id' => $bank[0], 'counter_account_id' => $rent])
            ->assertCreated()->assertJsonPath('data.type', 'payment')->assertJsonPath('data.date', '2026-01-31')->assertJsonPath('data.notes', 'Bank fee')->json('data');
        $this->assertEntry($voucher['journal_entry_id'], ['5030' => 250, '1015' => -250]);
        $this->postJson("/api/accounting/bank-statements/$id/vouchers", ['line_id' => $bank[0], 'counter_account_id' => $rent])->assertJsonValidationErrors('line_id');

        $this->postJson("/api/accounting/bank-statements/$id/vouchers", ['line_id' => $bank[1], 'party_type' => 'customer', 'party_id' => $customer->id])
            ->assertCreated()->assertJsonPath('data.unallocated', 4000);
        $this->assertSame([[], []], $this->openLines($id));
        $this->assertSame(3750, $this->balance('1015'));

        // The voucher cannot be cancelled while the bank says the money moved.
        $this->postJson("/api/accounting/vouchers/{$voucher['id']}/cancel")->assertJsonValidationErrors('status');
        $match = $this->getJson("/api/accounting/bank-statements/$id")->json('data.bank_lines.0.match_id');
        $this->deleteJson("/api/accounting/bank-matches/$match")->assertOk();
        $this->postJson("/api/accounting/vouchers/{$voucher['id']}/cancel")->assertOk();
    }

    public function test_a_cancelled_voucher_is_matched_with_its_reversal(): void
    {
        $today   = now()->toDateString();
        $voucher = $this->voucher('receipt', 900, $today);
        $this->postJson("/api/accounting/vouchers/{$voucher['id']}/cancel")->assertOk();

        $id = $this->import($this->csv([now()->format('d/m/Y').',Fee,,1.00,']), $today, -100)->assertCreated()->json('data.id');
        $this->assertCount(1, $this->openLines($id)[0]);
        $this->assertCount(0, $this->openLines($id)[1]);
    }

    public function test_a_statement_is_closed_when_every_bank_line_is_matched(): void
    {
        $this->voucher('receipt', 10000, '2026-01-05');
        $january = $this->import($this->csv(['05/01/2026,In,,,100.00', '06/01/2026,Fee,,1.00,']), '2026-01-31', 9900)->json('data.id');
        $url     = "/api/accounting/bank-statements/$january";
        $this->postJson("$url/close")->assertJsonValidationErrors('status');

        $this->voucher('payment', 100, '2026-01-31', ['notes' => 'Fee']);
        $this->voucher('payment', 700, '2026-01-31');
        [$bank, $books] = $this->openLines($january);
        $this->postJson("$url/auto-match")->assertOk()->assertJsonPath('data.matched', 0); // 25 days apart
        $matched = $this->match($january, $bank, [$books[0]])->assertOk()->json('data.bank_lines.1.match_id');

        // February has the payment that was outstanding, and closes only after January.
        $february = $this->import($this->csv(['02/02/2026,Out,,7.00,']), '2026-02-28', 9200)->json('data.id');
        $this->postJson("/api/accounting/bank-statements/$february/close")->assertJsonValidationErrors('status');
        $this->postJson("$url/close")->assertOk()->assertJsonPath('data.status', 'closed');
        $this->postJson("/api/accounting/bank-statements/$february/close")->assertOk();

        // January still shows what was outstanding at its end.
        $data = $this->getJson($url)->json('data');
        $this->assertExplained($data);
        $this->assertSame(-700, $data['outstanding_out']);
        $this->assertSame('2026-02-28', $this->getJson('/api/accounting/bank-accounts')->json('data.0.reconciled_to'));

        $this->deleteJson("/api/accounting/bank-matches/$matched")->assertJsonValidationErrors('status');
        $this->postJson("$url/reopen")->assertJsonValidationErrors('status');
        $this->postJson("/api/accounting/bank-statements/$february/reopen")->assertOk();
        $this->postJson("$url/reopen")->assertOk()->assertJsonPath('data.status', 'open');
    }

    public function test_deleting_a_statement_frees_our_lines(): void
    {
        $voucher = $this->voucher('receipt', 10000, '2026-01-05');
        $id      = $this->import($this->csv(['05/01/2026,In,,,100.00']), '2026-01-31', 10000)->json('data.id');
        $this->assertSame(1, JournalLine::whereNotNull('bank_match_id')->count());

        $this->deleteJson("/api/accounting/bank-statements/$id")->assertNoContent();
        $this->assertSame(0, JournalLine::whereNotNull('bank_match_id')->count());
        $this->postJson("/api/accounting/vouchers/{$voucher['id']}/cancel")->assertOk();
    }

    public function test_permissions(): void
    {
        $id = $this->import($this->csv(['05/01/2026,In,,,100.00']), '2026-01-31', 10000)->json('data.id');

        $user = $this->actAs('admin@erp.test');
        $user->syncRoles([]);
        $user->syncPermissions(['view-accounting']);
        $this->getJson("/api/accounting/bank-statements/$id")->assertOk();
        $this->postJson("/api/accounting/bank-statements/$id/close")->assertForbidden();
        $this->deleteJson("/api/accounting/bank-statements/$id")->assertForbidden();
        $this->postJson('/api/accounting/bank-accounts', ['name' => 'X'])->assertForbidden();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function voucher(string $type, int $amount, string $date, array $data = []): array
    {
        return $this->postJson('/api/accounting/vouchers', $data + [
            'type' => $type, 'date' => $date, 'amount' => $amount, 'method' => 'bank', 'cash_account_id' => $this->account('1015'),
            'counter_account_id' => $this->account($type === 'receipt' ? '3010' : '5030'),
        ])->assertCreated()->json('data');
    }

    /** @param string[] $rows date, details, reference, out, in */
    private function csv(array $rows): string
    {
        return implode("\n", ['Date,Details,Reference,Debit,Credit', ...$rows]);
    }

    private function preview(string $content)
    {
        return $this->post('/api/accounting/bank-statements/preview', ['file' => UploadedFile::fake()->createWithContent('jan.csv', $content)], ['Accept' => 'application/json'])->assertOk();
    }

    private function import(string $content, string $to, int $closing, int $opening = 0, array $columns = self::COLUMNS, string $name = 'jan.csv', ?string $from = null)
    {
        return $this->post('/api/accounting/bank-statements', array_filter([
            'from_date'       => $from,
            'file'            => UploadedFile::fake()->createWithContent($name, $content),
            'bank_account_id' => BankAccount::firstOrFail()->id,
            'to_date'         => $to,
            'opening_balance' => $opening,
            'closing_balance' => $closing,
            'header_row'      => 0,
            'date_order'      => 'dmy',
            'columns'         => $columns,
        ], fn ($value) => $value !== null), ['Accept' => 'application/json']);
    }

    private function match(int $id, array $bank, array $books)
    {
        return $this->postJson("/api/accounting/bank-statements/$id/matches", ['bank_line_ids' => $bank, 'book_line_ids' => $books]);
    }

    /** @return array{int[], int[]} the lines without a match: bank, books */
    private function openLines(int $id): array
    {
        $data = $this->getJson("/api/accounting/bank-statements/$id")->assertOk()->json('data');
        $open = fn (array $lines) => collect($lines)->whereNull('match_id')->pluck('id')->all();

        return [$open($data['bank_lines']), $open($data['book_lines'])];
    }

    private function assertExplained(array $data): void
    {
        $this->assertSame(
            $data['book_balance'],
            $data['closing_balance'] - $data['unmatched_bank'] + $data['outstanding_in'] + $data['outstanding_out'],
        );
    }
}

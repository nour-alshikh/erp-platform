<?php

namespace Tests\Feature;

use App\Models\Company;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\ChecksAccounting;
use Tests\TestCase;

class CompanySettingsTest extends TestCase
{
    use ChecksAccounting, RefreshDatabase;

    protected string $seeder = DatabaseSeeder::class;

    private const DETAILS = [
        'name' => 'Nile Trading', 'address' => '5 Tahrir St', 'tax_number' => '123-456-789',
        'currency' => 'EGP', 'fiscal_year_start_month' => 7,
    ];

    public function test_company_details_can_be_edited_and_everyone_can_read_them(): void
    {
        $this->actAs('admin@erp.test');
        $this->putJson('/api/settings/company', self::DETAILS)->assertOk()->assertJson(['data' => self::DETAILS]);
        $this->putJson('/api/settings/company', ['currency' => 'pounds', 'fiscal_year_start_month' => 13] + self::DETAILS)
            ->assertJsonValidationErrors(['currency', 'fiscal_year_start_month']);

        $this->actAs('hr@erp.test');
        $this->getJson('/api/settings/company')->assertOk()->assertJsonPath('data.name', 'Nile Trading');
        $this->putJson('/api/settings/company', self::DETAILS)->assertForbidden();
        $this->deleteJson('/api/settings/company/logo')->assertForbidden();
    }

    public function test_logo_is_stored_replaced_printed_and_removed(): void
    {
        Storage::fake(config('filesystems.default'));
        $this->actAs('admin@erp.test');
        $upload = fn (UploadedFile $file) => $this->postJson('/api/settings/company/logo', ['logo' => $file]);

        $upload(UploadedFile::fake()->create('logo.svg', 5, 'image/svg+xml'))->assertJsonValidationErrors('logo');
        $upload(UploadedFile::fake()->image('big.png')->size(600))->assertJsonValidationErrors('logo');

        $first = $upload(UploadedFile::fake()->image('logo.png', 40, 40))->assertOk()->json('data.logo');
        $this->assertStringStartsWith('data:image/png;base64,', $first);
        $upload(UploadedFile::fake()->image('logo.jpg', 40, 40))->assertOk();
        $this->assertCount(1, Storage::allFiles('logos'));

        $id = $this->postJson('/api/accounting/vouchers', [
            'type' => 'receipt', 'date' => now()->toDateString(), 'amount' => 100, 'method' => 'cash',
            'cash_account_id' => $this->account('1010'), 'counter_account_id' => $this->account('3010'),
        ])->assertCreated()->json('data.id');
        $this->assertStringStartsWith('data:image/jpeg;base64,', $this->getJson("/api/accounting/vouchers/$id")->json('data.company.logo'));

        $this->deleteJson('/api/settings/company/logo')->assertOk()->assertJsonPath('data.logo', null);
        $this->assertCount(0, Storage::allFiles('logos'));
    }

    public function test_ledger_starts_from_the_financial_year(): void
    {
        $company = new Company(['fiscal_year_start_month' => 7]);
        $this->assertSame('2025-07-01', $company->fiscalYearStart('2026-06-30'));
        $this->assertSame('2026-07-01', $company->fiscalYearStart('2026-07-01'));
        $this->assertSame('2026-01-01', (new Company())->fiscalYearStart('2026-12-31'));

        $this->actAs('admin@erp.test');
        $this->putJson('/api/settings/company', self::DETAILS)->assertOk();
        $this->getJson("/api/accounting/ledger?account_id={$this->account('1010')}&to=2026-03-10")
            ->assertOk()->assertJsonPath('data.from_date', '2025-07-01');
    }
}

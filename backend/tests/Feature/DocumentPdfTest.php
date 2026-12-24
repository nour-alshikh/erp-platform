<?php

namespace Tests\Feature;

use App\Helpers\AmountInWords;
use App\Jobs\Documents\GenerateDocumentPdfJob;
use App\Models\Company;
use App\Models\User;
use App\Modules\Auth\Repositories\Interfaces\UserRepositoryInterface;
use App\Modules\Accounting\Models\Voucher;
use App\Modules\Documents\Models\DocumentFile;
use App\Modules\HR\Models\Employee;
use App\Modules\Purchasing\Models\PurchaseOrder;
use App\Modules\Sales\Models\Quotation;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class DocumentPdfTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected $seeder = DatabaseSeeder::class;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake();
        $this->actAs('admin@erp.test');
    }

    private function pdf(array $data, string $locale = 'en'): string
    {
        $file = $this->postJson('/api/documents', $data, ['Accept-Language' => $locale])->assertCreated()->json('data');
        $this->assertSame('ready', $file['status']); // the queue runs at once in tests

        $response = $this->get("/api/documents/{$file['id']}/download")->assertOk()->assertHeader('content-type', 'application/pdf');
        $content  = $response->streamedContent();
        $this->assertStringStartsWith('%PDF-', $content);

        return $content;
    }

    public function test_every_document_becomes_a_pdf_in_both_languages(): void
    {
        $this->post('/api/settings/company/logo', ['logo' => UploadedFile::fake()->image('logo.png', 120, 60)])->assertOk();
        $this->stockIn();
        $invoice = $this->createInvoice($this->createCustomer(['name' => 'شركة النيل']), 9000);
        $this->confirmInvoice($invoice)->assertOk();
        $this->postJson('/api/sales/payments', ['invoice_id' => $invoice->id, 'amount' => 4000])->assertCreated();
        $run      = $this->postJson('/api/hr/payroll/run', ['month' => 1, 'year' => 2026])->assertCreated()->json('data.id');
        $employee = Employee::where('status', 'active')->firstOrFail()->id;

        foreach (['en', 'ar'] as $locale) {
            foreach ([
                ['type' => 'invoice', 'source_id' => $invoice->id],
                ['type' => 'quotation', 'source_id' => Quotation::firstOrFail()->id],
                ['type' => 'purchase_order', 'source_id' => PurchaseOrder::firstOrFail()->id],
                ['type' => 'voucher', 'source_id' => Voucher::firstOrFail()->id],
                ['type' => 'payslip', 'source_id' => $run, 'employee_id' => $employee],
            ] as $data) {
                // The logo is in the file, so it is a real picture and not a broken link.
                $this->assertStringContainsString('/Subtype /Image', $this->pdf($data, $locale));
            }
        }
        $this->assertSame("{$invoice->invoice_number}.pdf", DocumentFile::where('type', 'invoice')->firstOrFail()->name);
    }

    public function test_the_file_is_made_by_the_queue(): void
    {
        Queue::fake();
        $invoice = $this->createInvoice($this->createCustomer());
        $file    = $this->postJson('/api/documents', ['type' => 'invoice', 'source_id' => $invoice->id])->assertCreated()->json('data');

        $this->assertSame('pending', $file['status']);
        $this->getJson("/api/documents/{$file['id']}/download")->assertNotFound();
        Queue::assertPushed(GenerateDocumentPdfJob::class, 1);

        // The queue worker has no signed-in user.
        auth()->forgetGuards();
        $job = new GenerateDocumentPdfJob($file['id']);
        app()->call([$job, 'handle']);
        $this->assertSame('ready', DocumentFile::withoutGlobalScopes()->find($file['id'])->status);
        $job->failed();
        $this->assertSame('failed', DocumentFile::withoutGlobalScopes()->find($file['id'])->status);
    }

    public function test_who_can_make_and_download_a_document(): void
    {
        $invoice = $this->createInvoice($this->createCustomer());
        $id      = $this->postJson('/api/documents', ['type' => 'invoice', 'source_id' => $invoice->id])->assertCreated()->json('data.id');

        $this->postJson('/api/documents', ['type' => 'invoice', 'source_id' => 999999])->assertNotFound();
        $this->postJson('/api/documents', ['type' => 'secret', 'source_id' => 1])->assertStatus(422);
        $this->postJson('/api/documents', ['type' => 'payslip', 'source_id' => 1])->assertStatus(422);

        $this->actAs('hr@erp.test');
        $this->postJson('/api/documents', ['type' => 'invoice', 'source_id' => $invoice->id])->assertForbidden();
        $this->getJson("/api/documents/$id")->assertNotFound();
        $this->getJson("/api/documents/$id/download")->assertNotFound();

        $other = Company::create(['name' => 'Other', 'currency' => 'USD']);
        $admin = User::where('email', 'admin@erp.test')->firstOrFail();
        app(UserRepositoryInterface::class)->joinCompany($admin, $other->id, ['Super Admin']);
        $admin->update(['company_id' => $other->id]);
        $this->actAs('admin@erp.test');
        $this->postJson('/api/documents', ['type' => 'invoice', 'source_id' => $invoice->id])->assertNotFound();
    }

    public function test_files_are_deleted_after_a_day(): void
    {
        $data = ['type' => 'invoice', 'source_id' => $this->createInvoice($this->createCustomer())->id];
        $this->pdf($data);
        $old = DocumentFile::firstOrFail();
        Storage::assertExists($old->path);

        $this->travel(25)->hours();
        $this->pdf($data);
        Storage::assertMissing($old->path);
        $this->assertDatabaseMissing('document_files', ['id' => $old->id]);
    }

    public function test_amounts_in_words(): void
    {
        $this->assertSame('One thousand two hundred fifty and 50/100 USD only', AmountInWords::english(125050, 'USD'));
        $this->assertSame('فقط ألف ومائتان وخمسون و50/100 USD لا غير', AmountInWords::arabic(125050, 'USD'));
        $this->assertSame('Zero and 05/100 USD only', AmountInWords::english(5, 'USD'));
        $this->assertSame('فقط ثلاثة آلاف وأحد عشر EGP لا غير', AmountInWords::arabic(301100, 'EGP'));
        $this->assertSame('Twenty-one million one USD only', AmountInWords::english(2100000100, 'USD'));
    }
}

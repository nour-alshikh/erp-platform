<?php

namespace Tests\Feature;

use App\Modules\Accounting\Models\Account;
use App\Modules\Auth\Support\Permissions;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class LocaleTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected $seeder = DatabaseSeeder::class;

    public function test_messages_follow_the_language_of_the_request(): void
    {
        $login = ['email' => 'admin@erp.test', 'password' => 'wrong-password'];
        $this->postJson('/api/auth/login', $login)->assertJsonPath('message', 'Invalid credentials.');
        $this->postJson('/api/auth/login', $login, ['Accept-Language' => 'ar'])->assertJsonPath('message', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');

        $this->actAs('admin@erp.test');
        $this->postJson('/api/sales/customers', [], ['Accept-Language' => 'ar'])->assertStatus(422)->assertJsonPath('errors.name.0', 'الاسم مطلوب.');
        $this->postJson('/api/sales/customers', [], ['Accept-Language' => 'fr'])->assertJsonPath('errors.name.0', 'The name field is required.');

        $invoice = $this->createInvoice($this->createCustomer());
        $this->assertStringContainsString('المتاح: 0، المطلوب: 1', $this->withHeader('Accept-Language', 'ar')->confirmInvoice($invoice)->assertStatus(422)->json('errors.warehouse_id.0'));
        $this->getJson('/api/auth/permissions')->assertJsonPath('data.0.label', 'الموارد البشرية');
    }

    public function test_accounts_and_automatic_entries_are_shown_in_arabic_and_saved_as_they_were(): void
    {
        $this->actAs('admin@erp.test');
        $this->stockIn();
        $this->confirmInvoice($invoice = $this->createInvoice($this->createCustomer()))->assertOk();
        $cash = Account::where('code', '1010')->firstOrFail();
        $this->withHeader('Accept-Language', 'ar');

        $descriptions = collect($this->getJson('/api/accounting/journal-entries')->assertOk()->json('data'))->pluck('description');
        $this->assertContains("فاتورة {$invoice->invoice_number}", $descriptions);
        $this->assertContains("تكلفة البضاعة المباعة — {$invoice->invoice_number}", $descriptions);
        $this->assertContains('استلام البضاعة — شراء مخزون بالآجل', $descriptions);
        $this->assertContains('العملاء', collect($this->getJson('/api/reports/trial-balance')->assertOk()->json('data.rows'))->pluck('name'));

        // Saving the form as shown keeps the name; a new name is saved.
        $this->putJson("/api/accounting/accounts/{$cash->id}", ['name' => 'النقدية'])->assertOk()->assertJsonPath('data.name', 'النقدية');
        $this->assertSame('Cash', $cash->fresh()->name);
        $this->putJson("/api/accounting/accounts/{$cash->id}", ['name' => 'خزينة الفرع'])->assertOk()->assertJsonPath('data.name', 'خزينة الفرع');
        $this->assertSame('خزينة الفرع', $cash->fresh()->name);
    }

    public function test_every_message_has_an_arabic_text(): void
    {
        $arabic = json_decode(File::get(lang_path('ar.json')), true);
        $keys   = collect(Permissions::MODULES)->flatMap(fn (array $module) => [$module['label'], ...array_values($module['extra'])]);

        foreach ([...File::allFiles(app_path()), ...File::allFiles(resource_path('views/pdf'))] as $file) {
            preg_match_all("/(?:__|Column::\w+|new ExportTable)\(\s*'((?:[^'\\\\]|\\\\.)*)'/", $file->getContents(), $found);
            $keys = $keys->concat($found[1]);
        }

        $this->assertGreaterThan(200, $keys->unique()->count());
        $this->assertSame([], $keys->unique()->reject(fn (string $key) => isset($arabic[$key]))->values()->all());
    }

    public function test_arabic_texts_keep_their_placeholders(): void
    {
        foreach (json_decode(File::get(lang_path('ar.json')), true) as $english => $arabic) {
            if ($english === '(and :count more error)') {
                continue; // always one, so the number is not written
            }
            preg_match_all('/:[a-z]+/', $english, $expected);
            foreach ($expected[0] as $placeholder) {
                $this->assertStringContainsString($placeholder, $arabic, $english);
            }
        }
    }
}

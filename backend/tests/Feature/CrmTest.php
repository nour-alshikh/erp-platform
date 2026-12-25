<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Auth\Support\CompanyTeams;
use App\Modules\CRM\Models\FollowUp;
use App\Modules\CRM\Models\Lead;
use App\Modules\CRM\Models\Opportunity;
use App\Modules\Sales\Models\Customer;
use App\Modules\Settings\Models\ActivityLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\Concerns\ChecksAccounting;
use Tests\Concerns\CreatesDocuments;
use Tests\TestCase;

class CrmTest extends TestCase
{
    use ChecksAccounting, CreatesDocuments, RefreshDatabase;

    protected bool $seed = true;

    private User $rep;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-06-15');
        $this->rep = User::create([
            'name' => 'Sara Sales', 'email' => 'sara@erp.test', 'password' => 'password', 'is_active' => true,
            'company_id' => User::where('email', 'admin@erp.test')->firstOrFail()->company_id,
        ]);
        CompanyTeams::within($this->rep->company_id, fn () => $this->rep->syncRoles(['Sales Rep']));
        $this->actAs('sara@erp.test');
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private function lead(array $data = []): int
    {
        return $this->postJson('/api/crm/leads', $data + ['name' => 'Mona', 'company_name' => 'Mona Stores', 'phone' => '0100', 'source' => 'referral'])
            ->assertCreated()->json('data.id');
    }

    private function opportunity(array $data): int
    {
        return $this->postJson('/api/crm/opportunities', $data + ['title' => 'Ten laptops', 'amount' => 5000000])->assertCreated()->json('data.id');
    }

    private function followUp(array $data): int
    {
        return $this->postJson('/api/crm/follow-ups', $data + ['type' => 'call', 'due_on' => '2026-06-15'])->assertCreated()->json('data.id');
    }

    private function stage(int $id, string $stage, array $data = []): TestResponse
    {
        return $this->postJson("/api/crm/opportunities/$id/stage", ['stage' => $stage] + $data);
    }

    private function quote(int $customer, ?int $opportunity): TestResponse
    {
        return $this->postJson('/api/sales/quotations', [
            'customer_id' => $customer, 'opportunity_id' => $opportunity, 'date' => '2026-06-15',
            'lines'       => [['product_id' => $this->product(), 'qty' => 1, 'unit_price' => 9000]],
        ]);
    }

    // ── Leads ─────────────────────────────────────────────────────────────────

    public function test_a_lead_becomes_a_customer_with_its_opportunities(): void
    {
        $id = $this->lead();
        $this->getJson("/api/crm/leads/$id")->assertJsonPath('data.status', 'new')->assertJsonPath('data.assigned_to.id', $this->rep->id);
        $deal = $this->opportunity(['lead_id' => $id]);
        $this->getJson("/api/crm/opportunities/$deal")->assertJsonPath('data.party', 'Mona Stores')->assertJsonPath('data.customer', null);

        $customer = $this->postJson("/api/crm/leads/$id/convert")->assertOk()->assertJsonPath('data.status', 'converted')->json('data.customer.id');
        $this->assertSame(['Mona Stores', '0100'], array_values(Customer::findOrFail($customer)->only(['name', 'phone'])));
        $this->assertSame($customer, Opportunity::findOrFail($deal)->customer_id);
        $this->assertSame('Sara Sales', ActivityLog::where(['subject_type' => 'lead', 'subject_id' => $id, 'event' => 'created'])->firstOrFail()->new['assigned_to']);

        // Once only, and it stays as history.
        $this->postJson("/api/crm/leads/$id/convert")->assertJsonValidationErrors('status');
        $this->postJson("/api/crm/leads/$id/status", ['status' => 'lost'])->assertJsonValidationErrors('status');
        $this->deleteJson("/api/crm/leads/$id")->assertJsonValidationErrors('lead');

        // A later opportunity of the same lead is the customer's at once.
        $this->assertSame($customer, Opportunity::findOrFail($this->opportunity(['lead_id' => $id]))->customer_id);
    }

    public function test_a_lead_can_join_a_customer_that_is_already_there(): void
    {
        $customer = $this->createCustomer();
        $count    = Customer::count();
        $this->postJson("/api/crm/leads/{$this->lead()}/convert", ['customer_id' => $customer->id])->assertOk()->assertJsonPath('data.customer.id', $customer->id);
        $this->assertSame($count, Customer::count());
    }

    public function test_leads_are_edited_filtered_lost_and_deleted(): void
    {
        $id = $this->lead();
        $this->lead(['name' => 'Ali', 'company_name' => null, 'source' => 'phone', 'assigned_to' => null]);
        $this->putJson("/api/crm/leads/$id", ['name' => 'Mona Adel'])->assertOk()->assertJsonPath('data.name', 'Mona Adel');
        $this->getJson('/api/crm/leads?search=Adel')->assertJsonCount(1, 'data');
        $this->getJson('/api/crm/leads?source=phone')->assertJsonCount(1, 'data')->assertJsonPath('data.0.assigned_to', null);

        $this->followUp(['lead_id' => $id]);
        $this->postJson("/api/crm/leads/$id/status", ['status' => 'lost'])->assertOk()->assertJsonCount(0, 'data.follow_ups');
        $this->getJson('/api/crm/leads?status=lost')->assertJsonCount(1, 'data');
        $this->postJson("/api/crm/leads/$id/status", ['status' => 'converted'])->assertJsonValidationErrors('status');

        $this->deleteJson("/api/crm/leads/$id")->assertNoContent();
        $this->getJson("/api/crm/leads/$id")->assertNotFound();
    }

    // ── Opportunities ─────────────────────────────────────────────────────────

    public function test_an_opportunity_moves_through_its_stages(): void
    {
        $customer = $this->createCustomer()->id;
        $id = $this->opportunity(['customer_id' => $customer]);
        $this->opportunity(['customer_id' => $customer, 'amount' => 1000000, 'assigned_to' => null]);

        $this->stage($id, 'negotiation')->assertOk()->assertJsonPath('data.closed_on', null);
        $this->stage($id, 'lost')->assertJsonValidationErrors('lost_reason');
        $this->followUp(['opportunity_id' => $id]);
        $this->stage($id, 'lost', ['lost_reason' => 'Price'])->assertOk()
            ->assertJsonPath('data.closed_on', '2026-06-15')->assertJsonPath('data.lost_reason', 'Price')->assertJsonCount(0, 'data.follow_ups');

        $summary = $this->getJson('/api/crm/summary')->assertOk()->json('data');
        $this->assertSame([1, 1000000], [$summary['open_count'], $summary['open_amount']]);
        $this->assertSame(['stage' => 'lost', 'count' => 1, 'amount' => 5000000], $summary['stages'][5]);
        $this->getJson("/api/crm/summary?assigned_to={$this->rep->id}")->assertJsonPath('data.open_count', 0);

        // Closed ones are counted in their month only.
        $this->travelTo('2026-07-01');
        $this->assertSame(0, $this->getJson('/api/crm/summary')->json('data.stages.5.count'));

        $this->stage($id, 'qualified')->assertOk()->assertJsonPath('data.closed_on', null)->assertJsonPath('data.lost_reason', null);
        $this->assertSame(6000000, $this->getJson('/api/crm/summary')->json('data.open_amount'));
    }

    public function test_an_opportunity_needs_one_lead_or_customer(): void
    {
        $data = ['title' => 'x', 'amount' => 1];
        $this->postJson('/api/crm/opportunities', $data)->assertJsonValidationErrors('lead_id');
        $this->postJson('/api/crm/opportunities', $data + ['lead_id' => $this->lead(), 'customer_id' => $this->createCustomer()->id])->assertJsonValidationErrors('customer_id');
        $this->postJson('/api/crm/opportunities', ['amount' => -1, 'customer_id' => $this->createCustomer()->id])->assertJsonValidationErrors(['title', 'amount']);
    }

    public function test_a_quotation_moves_its_opportunity_and_an_order_wins_it(): void
    {
        $customer = $this->createCustomer()->id;
        $id       = $this->opportunity(['customer_id' => $customer]);

        $this->quote($this->createCustomer(['name' => 'Other'])->id, $id)->assertJsonValidationErrors('customer_id');
        $this->assertSame('new', Opportunity::findOrFail($id)->stage);
        $quotation = $this->quote($customer, $id)->assertCreated()->assertJsonPath('data.opportunity_id', $id)->json('data.id');
        $this->getJson("/api/crm/opportunities/$id")->assertJsonPath('data.stage', 'proposal')->assertJsonPath('data.quotations.0.id', $quotation);

        // A second offer does not move it back.
        $this->stage($id, 'negotiation');
        $this->quote($customer, $id)->assertCreated();
        $this->assertSame('negotiation', Opportunity::findOrFail($id)->stage);

        $order = $this->postJson("/api/sales/quotations/$quotation/convert")->assertCreated()->json('data.id');
        $this->getJson("/api/crm/opportunities/$id")->assertJsonPath('data.stage', 'won')->assertJsonPath('data.closed_on', '2026-06-15')
            ->assertJsonPath('data.quotations.0.order_id', $order);
        $this->stage($id, 'lost', ['lost_reason' => 'x'])->assertJsonValidationErrors('stage');
        $this->quote($customer, $id)->assertJsonValidationErrors('opportunity_id');
        $this->quote($customer, null)->assertCreated();
    }

    // ── Follow-ups ────────────────────────────────────────────────────────────

    public function test_follow_ups_are_planned_done_and_told(): void
    {
        $lead   = $this->lead();
        $alerts = fn () => collect($this->getJson('/api/notifications')->assertOk()->json('data'))->where('type', 'follow_up_due')->values();
        $id     = $this->followUp(['lead_id' => $lead, 'notes' => 'Send prices']);
        $later  = $this->followUp(['lead_id' => $lead, 'due_on' => '2026-06-20']);
        $this->assertSame('Mona Stores', $alerts()->sole()['data']['party']);

        $when = fn (string $when) => array_column($this->getJson("/api/crm/follow-ups?when=$when")->json('data'), 'id');
        $this->assertSame([[$id], [], [$later], []], array_map($when, ['due', 'overdue', 'upcoming', 'done']));

        $this->postJson("/api/crm/follow-ups/$id/done", ['result' => 'Wants an offer', 'next' => ['type' => 'meeting', 'due_on' => '2026-06-18']])
            ->assertOk()->assertJsonPath('data.done_on', '2026-06-15');
        $this->assertCount(0, $alerts());
        $this->assertSame('contacted', Lead::findOrFail($lead)->status);
        $this->assertSame(['meeting', 'call', 'call'], array_column($this->getJson("/api/crm/leads/$lead")->json('data.follow_ups'), 'type'));

        // What was done stays as it is.
        $this->postJson("/api/crm/follow-ups/$id/done")->assertJsonValidationErrors('follow_up');
        $this->putJson("/api/crm/follow-ups/$id", ['type' => 'call', 'due_on' => '2026-06-15'])->assertJsonValidationErrors('follow_up');
        $this->deleteJson("/api/crm/follow-ups/$id")->assertJsonValidationErrors('follow_up');

        // Told again after it was moved.
        $this->travelTo('2026-06-20');
        $this->postJson('/api/notifications/read', ['keys' => ["follow_up_due:$later:2026-06-20"]])->assertNoContent();
        $this->assertTrue($alerts()->firstWhere('key', "follow_up_due:$later:2026-06-20")['read']);
        $this->putJson("/api/crm/follow-ups/$later", ['type' => 'call', 'due_on' => '2026-06-19'])->assertOk();
        $this->assertFalse($alerts()->firstWhere('key', "follow_up_due:$later:2026-06-19")['read']);

        // Only to the one who has to do it.
        $this->actAs('admin@erp.test');
        $this->assertCount(0, $alerts());
        $this->deleteJson("/api/crm/follow-ups/$later")->assertNoContent();
    }

    public function test_a_call_that_already_happened_is_written_down(): void
    {
        $lead = $this->lead();
        $this->postJson('/api/crm/follow-ups', ['lead_id' => $lead, 'type' => 'call', 'due_on' => '2026-06-16', 'is_done' => true])->assertJsonValidationErrors('due_on');
        $id = $this->followUp(['lead_id' => $lead, 'due_on' => '2026-06-10', 'is_done' => true, 'result' => 'Will think']);
        $this->assertSame(['2026-06-10', 'Will think'], [FollowUp::findOrFail($id)->done_on->toDateString(), FollowUp::findOrFail($id)->result]);
        $this->assertSame('contacted', Lead::findOrFail($lead)->status);

        // The opportunity shows what was said to its lead.
        $deal = $this->opportunity(['lead_id' => $lead]);
        $this->followUp(['opportunity_id' => $deal]);
        $this->getJson("/api/crm/opportunities/$deal")->assertJsonCount(2, 'data.follow_ups');
        $this->getJson("/api/crm/leads/$lead")->assertJsonCount(1, 'data.follow_ups');
        $this->postJson('/api/crm/follow-ups', ['type' => 'call', 'due_on' => '2026-06-16'])->assertJsonValidationErrors('lead_id');
    }

    // ── Who may ───────────────────────────────────────────────────────────────

    public function test_who_may_use_the_crm(): void
    {
        $lead = $this->lead();
        $deal = $this->opportunity(['customer_id' => $this->createCustomer()->id]);
        $this->assertContains($this->rep->id, array_column($this->getJson('/api/crm/users')->assertOk()->json('data'), 'id'));
        $this->assertSame(['id', 'name'], array_keys($this->getJson('/api/crm/users')->json('data.0')));

        $this->actAs('hr@erp.test');
        foreach (['crm/leads', 'crm/opportunities', 'crm/follow-ups', 'crm/summary', 'crm/users', 'exports/leads', "crm/leads/$lead"] as $url) {
            $this->getJson("/api/$url")->assertForbidden();
        }
        $this->postJson('/api/crm/leads', ['name' => 'x'])->assertForbidden();
        $this->stage($deal, 'won')->assertForbidden();

        $this->actAs('admin@erp.test');
        $this->deleteJson("/api/crm/leads/$lead")->assertNoContent();
        $this->deleteJson("/api/crm/opportunities/$deal")->assertNoContent();
        $this->getJson('/api/crm/opportunities')->assertJsonCount(0, 'data');
    }
}

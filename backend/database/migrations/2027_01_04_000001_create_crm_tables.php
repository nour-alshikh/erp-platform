<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Someone who may become a customer.
        Schema::create('leads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('company_name')->nullable();
            $table->string('phone', 50)->nullable();
            $table->string('email')->nullable();
            $table->string('source', 20)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->enum('status', ['new', 'contacted', 'converted', 'lost'])->default('new');
            $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete(); // what it became
            $table->timestamps();
            $table->softDeletes();

            $table->index(['company_id', 'status']);
        });

        // A sale that may happen, to a lead or to a customer.
        Schema::create('opportunities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('lead_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title');
            $table->unsignedBigInteger('amount')->default(0); // expected, in the currency of the company
            $table->enum('stage', ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'])->default('new');
            $table->date('expected_on')->nullable();
            $table->date('closed_on')->nullable();
            $table->string('lost_reason')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['company_id', 'stage']);
        });

        // A call, a visit or a message, planned or done. It belongs to a lead or to an opportunity.
        Schema::create('follow_ups', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('lead_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('opportunity_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('type', 20);
            $table->date('due_on');
            $table->text('notes')->nullable();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->date('done_on')->nullable();
            $table->text('result')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['company_id', 'assigned_to', 'done_on', 'due_on']);
        });

        Schema::table('quotations', function (Blueprint $table) {
            $table->foreignId('opportunity_id')->nullable()->after('customer_id')->constrained()->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('quotations', fn (Blueprint $table) => $table->dropConstrainedForeignId('opportunity_id'));
        Schema::dropIfExists('follow_ups');
        Schema::dropIfExists('opportunities');
        Schema::dropIfExists('leads');
    }
};

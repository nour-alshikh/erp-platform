<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A PDF a user asked for. The queue makes it, and it is deleted a day later.
        Schema::create('document_files', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('type', 30); // invoice, quotation, purchase_order, voucher, payslip
            $table->unsignedBigInteger('source_id');
            $table->foreignId('employee_id')->nullable()->constrained()->cascadeOnDelete(); // payslips only
            $table->string('locale', 5);
            $table->enum('status', ['pending', 'ready', 'failed'])->default('pending');
            $table->string('name')->nullable();
            $table->string('path')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('document_files');
    }
};

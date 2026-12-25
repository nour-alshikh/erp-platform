<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('budgets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            // Null for the whole company. Never set to null later: that would turn it into another budget.
            $table->foreignId('branch_id')->nullable()->constrained()->restrictOnDelete();
            $table->date('year_start'); // first day of the financial year
            $table->bigInteger('revenue')->default(0);  // sums of the lines
            $table->bigInteger('expenses')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['company_id', 'year_start']);
        });

        Schema::create('budget_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('budget_id')->constrained()->cascadeOnDelete();
            $table->foreignId('account_id')->constrained()->restrictOnDelete();
            $table->date('month'); // its first day
            $table->bigInteger('amount'); // below zero for what reduces income, such as sales returns
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['budget_id', 'account_id', 'month']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('budget_lines');
        Schema::dropIfExists('budgets');
    }
};

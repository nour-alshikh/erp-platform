<?php

use App\Modules\Budgets\Controllers\BudgetController;
use Illuminate\Support\Facades\Route;

Route::get('reports/budget', [BudgetController::class, 'compare'])->middleware('permission:view-reports');

Route::middleware('permission:view-accounting')->group(function () {
    Route::get('budgets/suggestion', [BudgetController::class, 'suggestion']);
    Route::apiResource('budgets', BudgetController::class)
        ->middlewareFor('store', 'permission:create-accounting')
        ->middlewareFor('update', 'permission:edit-accounting')
        ->middlewareFor('destroy', 'permission:delete-accounting');
});

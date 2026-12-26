<?php

use App\Modules\Reports\Controllers\DashboardController;
use App\Modules\Reports\Controllers\ExportController;
use App\Modules\Reports\Controllers\OverviewController;
use App\Modules\Reports\Controllers\ReportController;
use App\Modules\Reports\Services\OverviewService;
use Illuminate\Support\Facades\Route;

// Any list or report as xlsx or csv. ExportRequest checks the permission of the one asked for.
Route::get('exports/{name}', [ExportController::class, 'show']);

// The first page of each big module, for whoever may open the module.
foreach (OverviewService::MODULES as $module => $permission) {
    Route::get("overview/{$module}", [OverviewController::class, 'show'])->defaults('module', $module)
        ->middleware("permission:{$permission}");
}

Route::prefix('reports')->middleware('permission:view-reports')->group(function () {
    // Dashboard (Phase 10)
    Route::get('/dashboard',       [DashboardController::class, 'index']);
    Route::get('/kpis',            [DashboardController::class, 'kpis']);
    Route::get('/revenue-trend',   [DashboardController::class, 'revenueTrend']);
    Route::get('/top-products',    [DashboardController::class, 'topProducts']);
    Route::get('/top-customers',   [DashboardController::class, 'topCustomers']);
    Route::get('/low-stock',       [DashboardController::class, 'lowStock']);
    Route::get('/recent-activity', [DashboardController::class, 'recentActivity']);

    // Financial Reports (Phase 9)
    Route::get('/trial-balance',    [ReportController::class, 'trialBalance']);
    Route::get('/income-statement', [ReportController::class, 'incomeStatement']);
    Route::get('/balance-sheet',    [ReportController::class, 'balanceSheet']);
    Route::get('/vat-return',       [ReportController::class, 'vatReturn']);
    Route::get('/sales',            [ReportController::class, 'sales']);
    Route::get('/ar-aging',         [ReportController::class, 'arAging']);
    Route::get('/ap-aging',         [ReportController::class, 'apAging']);
});

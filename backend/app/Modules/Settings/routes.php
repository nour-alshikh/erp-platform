<?php

use App\Modules\Settings\Controllers\CompanyController;
use Illuminate\Support\Facades\Route;

Route::prefix('settings')->group(function () {
    // Every user needs the company name, currency and logo for screens and printing.
    Route::get('company', [CompanyController::class, 'show']);

    Route::middleware('permission:manage-company')->group(function () {
        Route::put('company',         [CompanyController::class, 'update']);
        Route::post('company/logo',   [CompanyController::class, 'storeLogo']);
        Route::delete('company/logo', [CompanyController::class, 'destroyLogo']);
    });
});

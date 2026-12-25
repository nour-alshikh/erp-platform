<?php

use App\Modules\CRM\Controllers\FollowUpController;
use App\Modules\CRM\Controllers\LeadController;
use App\Modules\CRM\Controllers\OpportunityController;
use Illuminate\Support\Facades\Route;

// Selling begins here, so whoever works in sales works with these too.
Route::prefix('crm')->middleware('permission:view-sales')->group(function () {
    Route::get('summary', [OpportunityController::class, 'summary']);
    Route::get('users',   [OpportunityController::class, 'users']);

    foreach (['leads' => LeadController::class, 'opportunities' => OpportunityController::class] as $name => $controller) {
        Route::apiResource($name, $controller)
            ->middlewareFor('store', 'permission:create-sales')
            ->middlewareFor('update', 'permission:edit-sales')
            ->middlewareFor('destroy', 'permission:delete-sales');
    }
    Route::apiResource('follow-ups', FollowUpController::class)->except(['show'])
        ->middlewareFor('store', 'permission:create-sales')
        ->middlewareFor(['update', 'destroy'], 'permission:edit-sales');

    Route::post('leads/{id}/convert', [LeadController::class, 'convert'])->middleware('permission:create-sales');
    Route::middleware('permission:edit-sales')->group(function () {
        Route::post('leads/{id}/status',        [LeadController::class, 'status']);
        Route::post('opportunities/{id}/stage', [OpportunityController::class, 'stage']);
        Route::post('follow-ups/{id}/done',     [FollowUpController::class, 'finish']);
    });
});

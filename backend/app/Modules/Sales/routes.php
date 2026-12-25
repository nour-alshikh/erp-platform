<?php

use App\Modules\Sales\Controllers\CustomerController;
use App\Modules\Sales\Controllers\QuotationController;
use App\Modules\Sales\Controllers\SalesOrderController;
use App\Modules\Sales\Controllers\InvoiceController;
use App\Modules\Sales\Controllers\PaymentController;
use App\Modules\Sales\Controllers\SalesReturnController;
use Illuminate\Support\Facades\Route;

Route::prefix('sales')->middleware('permission:view-sales')->group(function () {
    Route::apiResource('customers',  CustomerController::class)
        ->middlewareFor('store', 'permission:create-sales')
        ->middlewareFor('update', 'permission:edit-sales')
        ->middlewareFor('destroy', 'permission:delete-sales');
    Route::get('customers/{id}/statement', [CustomerController::class, 'statement']);
    Route::apiResource('quotations', QuotationController::class)->except(['destroy'])
        ->middlewareFor('store', 'permission:create-sales')
        ->middlewareFor('update', 'permission:edit-sales');
    Route::post('quotations/{id}/convert', [QuotationController::class, 'convertToOrder'])
        ->middleware('permission:manage-invoices');

    Route::apiResource('orders', SalesOrderController::class)->only(['index', 'show']);
    Route::post('orders/{id}/invoice', [SalesOrderController::class, 'convertToInvoice'])
        ->middleware('permission:manage-invoices');

    Route::apiResource('invoices', InvoiceController::class)->only(['index', 'show']);
    Route::post('invoices/{id}/confirm', [InvoiceController::class, 'confirm'])
        ->middleware('permission:manage-invoices');
    Route::post('invoices/{id}/cancel',  [InvoiceController::class, 'cancel'])
        ->middleware('permission:manage-invoices');

    Route::post('payments', [PaymentController::class, 'store'])
        ->middleware('permission:manage-invoices');

    Route::apiResource('returns', SalesReturnController::class)->only(['index', 'show']);
    Route::get('returns/{id}/open-documents', [SalesReturnController::class, 'openDocuments']);
    Route::middleware('permission:manage-invoices')->group(function () {
        Route::post('returns',               [SalesReturnController::class, 'store']);
        Route::post('returns/{id}/allocate', [SalesReturnController::class, 'allocate']);
        Route::post('returns/{id}/refund',   [SalesReturnController::class, 'refund']);
        Route::post('returns/{id}/cancel',   [SalesReturnController::class, 'cancel']);
    });
});

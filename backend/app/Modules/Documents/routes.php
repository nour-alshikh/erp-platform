<?php

use App\Modules\Documents\Controllers\DocumentController;
use Illuminate\Support\Facades\Route;

// Each type of document needs its own permission, checked by StoreDocumentRequest.
Route::prefix('documents')->group(function () {
    Route::post('/',             [DocumentController::class, 'store']);
    Route::get('/{id}',          [DocumentController::class, 'show'])->whereNumber('id');
    Route::get('/{id}/download', [DocumentController::class, 'download'])->whereNumber('id');
});

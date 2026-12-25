<?php

use App\Modules\HR\Controllers\AttendanceController;
use App\Modules\HR\Controllers\DepartmentController;
use App\Modules\HR\Controllers\EmployeeController;
use App\Modules\HR\Controllers\LeaveController;
use App\Modules\HR\Controllers\LeaveTypeController;
use App\Modules\HR\Controllers\PayrollController;
use App\Modules\HR\Controllers\PositionController;
use Illuminate\Support\Facades\Route;

Route::prefix('hr')->middleware('permission:view-hr')->group(function () {
    Route::apiResource('departments', DepartmentController::class)
        ->middlewareFor('store', 'permission:create-hr')
        ->middlewareFor('update', 'permission:edit-hr')
        ->middlewareFor('destroy', 'permission:delete-hr');
    Route::apiResource('positions',   PositionController::class)
        ->middlewareFor('store', 'permission:create-hr')
        ->middlewareFor('update', 'permission:edit-hr')
        ->middlewareFor('destroy', 'permission:delete-hr');
    Route::apiResource('employees',   EmployeeController::class)
        ->middlewareFor('store', 'permission:create-hr')
        ->middlewareFor('update', 'permission:edit-hr')
        ->middlewareFor('destroy', 'permission:delete-hr');

    Route::prefix('attendance')->group(function () {
        Route::get('/',           [AttendanceController::class, 'index']);
        Route::post('/clock-in',  [AttendanceController::class, 'clockIn'])->middleware('permission:create-hr');
        Route::post('/clock-out', [AttendanceController::class, 'clockOut'])->middleware('permission:create-hr');
        Route::post('/manual',    [AttendanceController::class, 'manual'])->middleware('permission:manage-employees');
    });

    Route::prefix('leaves')->group(function () {
        Route::get('/',               [LeaveController::class, 'index']);
        Route::post('/',              [LeaveController::class, 'store'])->middleware('permission:create-hr');
        Route::put('/{id}/approve',   [LeaveController::class, 'approve'])->middleware('permission:manage-employees');
        Route::put('/{id}/reject',    [LeaveController::class, 'reject'])->middleware('permission:manage-employees');
        Route::apiResource('types',   LeaveTypeController::class)->middleware('permission:manage-employees');
    });

    Route::prefix('payroll')->middleware('permission:manage-payroll')->group(function () {
        Route::get('/',                    [PayrollController::class, 'index']);
        Route::get('/settings',            [PayrollController::class, 'settings']);
        Route::put('/settings',            [PayrollController::class, 'updateSettings']);
        Route::post('/run',                [PayrollController::class, 'run']);
        Route::get('/{id}',               [PayrollController::class, 'show']);
        Route::post('/{id}/recalculate',  [PayrollController::class, 'recalculate']);
        Route::post('/{id}/items',        [PayrollController::class, 'storeItem']);
        Route::delete('/{id}/items/{item}', [PayrollController::class, 'destroyItem']);
        Route::post('/{id}/approve',      [PayrollController::class, 'approve']);
        Route::post('/{id}/cancel',       [PayrollController::class, 'cancel']);
        Route::get('/{id}/payslip/{emp}', [PayrollController::class, 'payslip']);
    });
});

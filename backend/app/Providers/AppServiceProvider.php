<?php

namespace App\Providers;

use App\Modules\Auth\Services\AccessService;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // ── HR Module ────────────────────────────────────────────────────────
        $this->app->bind(
            \App\Modules\HR\Repositories\Interfaces\DepartmentRepositoryInterface::class,
            \App\Modules\HR\Repositories\DepartmentRepository::class,
        );
        $this->app->bind(
            \App\Modules\HR\Repositories\Interfaces\PositionRepositoryInterface::class,
            \App\Modules\HR\Repositories\PositionRepository::class,
        );
        $this->app->bind(
            \App\Modules\HR\Repositories\Interfaces\EmployeeRepositoryInterface::class,
            \App\Modules\HR\Repositories\EmployeeRepository::class,
        );
        $this->app->bind(
            \App\Modules\HR\Repositories\Interfaces\AttendanceRepositoryInterface::class,
            \App\Modules\HR\Repositories\AttendanceRepository::class,
        );
        $this->app->bind(
            \App\Modules\HR\Repositories\Interfaces\LeaveTypeRepositoryInterface::class,
            \App\Modules\HR\Repositories\LeaveTypeRepository::class,
        );
        $this->app->bind(
            \App\Modules\HR\Repositories\Interfaces\LeaveRequestRepositoryInterface::class,
            \App\Modules\HR\Repositories\LeaveRequestRepository::class,
        );
        $this->app->bind(
            \App\Modules\HR\Repositories\Interfaces\PayrollRunRepositoryInterface::class,
            \App\Modules\HR\Repositories\PayrollRunRepository::class,
        );

        // ── Accounting Module ────────────────────────────────────────────────
        $this->app->bind(
            \App\Modules\Accounting\Repositories\Interfaces\AccountRepositoryInterface::class,
            \App\Modules\Accounting\Repositories\AccountRepository::class,
        );
        $this->app->bind(
            \App\Modules\Accounting\Repositories\Interfaces\JournalEntryRepositoryInterface::class,
            \App\Modules\Accounting\Repositories\JournalEntryRepository::class,
        );

        $this->app->bind(
            \App\Modules\Accounting\Repositories\Interfaces\VoucherRepositoryInterface::class,
            \App\Modules\Accounting\Repositories\VoucherRepository::class,
        );

        $this->app->bind(
            \App\Modules\Accounting\Repositories\Interfaces\OpeningBalanceRepositoryInterface::class,
            \App\Modules\Accounting\Repositories\OpeningBalanceRepository::class,
        );

        $this->app->bind(
            \App\Modules\Accounting\Repositories\Interfaces\ReturnNoteRepositoryInterface::class,
            \App\Modules\Accounting\Repositories\ReturnNoteRepository::class,
        );

        $this->app->bind(
            \App\Modules\Accounting\Repositories\Interfaces\BankRepositoryInterface::class,
            \App\Modules\Accounting\Repositories\BankRepository::class,
        );
        $this->app->bind(
            \App\Modules\Accounting\Repositories\Interfaces\CurrencyRepositoryInterface::class,
            \App\Modules\Accounting\Repositories\CurrencyRepository::class,
        );

        // ── Assets Module ────────────────────────────────────────────────────
        $this->app->bind(
            \App\Modules\Assets\Repositories\Interfaces\FixedAssetRepositoryInterface::class,
            \App\Modules\Assets\Repositories\FixedAssetRepository::class,
        );
        $this->app->bind(
            \App\Modules\Assets\Repositories\Interfaces\DepreciationRunRepositoryInterface::class,
            \App\Modules\Assets\Repositories\DepreciationRunRepository::class,
        );

        // ── Budgets Module ───────────────────────────────────────────────────
        $this->app->bind(
            \App\Modules\Budgets\Repositories\Interfaces\BudgetRepositoryInterface::class,
            \App\Modules\Budgets\Repositories\BudgetRepository::class,
        );

        // ── Manufacturing Module ─────────────────────────────────────────────
        $this->app->bind(
            \App\Modules\Manufacturing\Repositories\Interfaces\BomRepositoryInterface::class,
            \App\Modules\Manufacturing\Repositories\BomRepository::class,
        );
        $this->app->bind(
            \App\Modules\Manufacturing\Repositories\Interfaces\ManufacturingOrderRepositoryInterface::class,
            \App\Modules\Manufacturing\Repositories\ManufacturingOrderRepository::class,
        );

        // ── CRM Module ───────────────────────────────────────────────────────
        $this->app->bind(
            \App\Modules\CRM\Repositories\Interfaces\LeadRepositoryInterface::class,
            \App\Modules\CRM\Repositories\LeadRepository::class,
        );
        $this->app->bind(
            \App\Modules\CRM\Repositories\Interfaces\OpportunityRepositoryInterface::class,
            \App\Modules\CRM\Repositories\OpportunityRepository::class,
        );
        $this->app->bind(
            \App\Modules\CRM\Repositories\Interfaces\FollowUpRepositoryInterface::class,
            \App\Modules\CRM\Repositories\FollowUpRepository::class,
        );

        // ── Auth & Settings Modules ──────────────────────────────────────────
        $this->app->bind(
            \App\Modules\Auth\Repositories\Interfaces\UserRepositoryInterface::class,
            \App\Modules\Auth\Repositories\UserRepository::class,
        );
        $this->app->bind(
            \App\Modules\Auth\Repositories\Interfaces\RoleRepositoryInterface::class,
            \App\Modules\Auth\Repositories\RoleRepository::class,
        );
        $this->app->bind(
            \App\Modules\Settings\Repositories\Interfaces\CompanyRepositoryInterface::class,
            \App\Modules\Settings\Repositories\CompanyRepository::class,
        );
        $this->app->bind(
            \App\Modules\Settings\Repositories\Interfaces\ActivityLogRepositoryInterface::class,
            \App\Modules\Settings\Repositories\ActivityLogRepository::class,
        );

        $this->app->bind(
            \App\Modules\Settings\Repositories\Interfaces\BranchRepositoryInterface::class,
            \App\Modules\Settings\Repositories\BranchRepository::class,
        );

        // ── Notifications & Documents Modules ────────────────────────────────
        $this->app->bind(
            \App\Modules\Notifications\Repositories\Interfaces\NotificationRepositoryInterface::class,
            \App\Modules\Notifications\Repositories\NotificationRepository::class,
        );
        $this->app->bind(
            \App\Modules\Documents\Repositories\Interfaces\DocumentFileRepositoryInterface::class,
            \App\Modules\Documents\Repositories\DocumentFileRepository::class,
        );

        // ── Inventory Module ─────────────────────────────────────────────────
        $this->app->bind(
            \App\Modules\Inventory\Repositories\Interfaces\ProductRepositoryInterface::class,
            \App\Modules\Inventory\Repositories\ProductRepository::class,
        );
        $this->app->bind(
            \App\Modules\Inventory\Repositories\Interfaces\WarehouseRepositoryInterface::class,
            \App\Modules\Inventory\Repositories\WarehouseRepository::class,
        );
        $this->app->bind(
            \App\Modules\Inventory\Repositories\Interfaces\StockMovementRepositoryInterface::class,
            \App\Modules\Inventory\Repositories\StockMovementRepository::class,
        );
        $this->app->bind(
            \App\Modules\Inventory\Repositories\Interfaces\StockLayerRepositoryInterface::class,
            \App\Modules\Inventory\Repositories\StockLayerRepository::class,
        );

        // ── Sales Module ─────────────────────────────────────────────────────
        $this->app->bind(
            \App\Modules\Sales\Repositories\Interfaces\CustomerRepositoryInterface::class,
            \App\Modules\Sales\Repositories\CustomerRepository::class,
        );
        $this->app->bind(
            \App\Modules\Sales\Repositories\Interfaces\QuotationRepositoryInterface::class,
            \App\Modules\Sales\Repositories\QuotationRepository::class,
        );
        $this->app->bind(
            \App\Modules\Sales\Repositories\Interfaces\SalesOrderRepositoryInterface::class,
            \App\Modules\Sales\Repositories\SalesOrderRepository::class,
        );
        $this->app->bind(
            \App\Modules\Sales\Repositories\Interfaces\InvoiceRepositoryInterface::class,
            \App\Modules\Sales\Repositories\InvoiceRepository::class,
        );

        // ── Purchasing Module ────────────────────────────────────────────────
        $this->app->bind(
            \App\Modules\Purchasing\Repositories\Interfaces\VendorRepositoryInterface::class,
            \App\Modules\Purchasing\Repositories\VendorRepository::class,
        );
        $this->app->bind(
            \App\Modules\Purchasing\Repositories\Interfaces\PurchaseOrderRepositoryInterface::class,
            \App\Modules\Purchasing\Repositories\PurchaseOrderRepository::class,
        );
        $this->app->bind(
            \App\Modules\Purchasing\Repositories\Interfaces\GrnRepositoryInterface::class,
            \App\Modules\Purchasing\Repositories\GrnRepository::class,
        );
        $this->app->bind(
            \App\Modules\Purchasing\Repositories\Interfaces\VendorBillRepositoryInterface::class,
            \App\Modules\Purchasing\Repositories\VendorBillRepository::class,
        );

        // ── POS Module ───────────────────────────────────────────────────────
        $this->app->bind(
            \App\Modules\POS\Repositories\Interfaces\PosSessionRepositoryInterface::class,
            \App\Modules\POS\Repositories\PosSessionRepository::class,
        );
        $this->app->bind(
            \App\Modules\POS\Repositories\Interfaces\PosReturnRepositoryInterface::class,
            \App\Modules\POS\Repositories\PosReturnRepository::class,
        );
    }

    public function boot(): void
    {
        // Every request with a token works in the company of that token.
        Sanctum::authenticateAccessTokensUsing(
            fn (PersonalAccessToken $token, bool $isValid) => $isValid && $this->app->make(AccessService::class)->activate($token),
        );

        // Values stored in vouchers.party_type
        Relation::morphMap([
            'customer' => \App\Modules\Sales\Models\Customer::class,
            'vendor'   => \App\Modules\Purchasing\Models\Vendor::class,
            'employee' => \App\Modules\HR\Models\Employee::class,
        ]);
    }
}

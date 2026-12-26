# CLAUDE.md — ERP Project

## Project Overview
Full-stack ERP built with Laravel 11 + Next.js 14.
Covers: HR, Accounting, Inventory, Manufacturing, CRM, Sales, Purchasing, POS, Fixed Assets, Budgets.

## Commands

### Backend (Laravel — run from `/backend`)
- `php artisan serve`                          — start API server (port 8000)
- `php artisan migrate:fresh --seed`           — reset and seed DB
- `php artisan queue:work --queue=high,default` — start worker
- `php artisan test`                           — run test suite
- `php artisan module:list`                    — list all modules

### Frontend (Next.js — run from `/frontend`)
- `npm run dev`    — start Next.js (port 3000)
- `npm run build`  — production build
- `npm run lint`   — ESLint check
- `npm run types`  — TypeScript check
- `dev` and `build` first copy `docs/user-guide` to `public/guide` for the Help button; a new screen gets its guide section in `lib/guide.ts`
- `npm run i18n:check` — every screen text has an Arabic translation

## Architecture Decisions
- Modular Laravel: each ERP module in `app/Modules/{ModuleName}/`
- Repository + Service pattern throughout
- Spatie permission: one permission set per module per role
- All financial amounts stored as integers (cents) to avoid float precision
- `company_id` on every table; the active company belongs to the access token, read it from `auth()->user()->company_id`
- Validate ids with `InCompany::exists('table')`, never plain `exists:` (it accepts other companies' rows)
- Roles are assigned per company (Spatie teams); use `CompanyTeams::within($companyId, fn)` to work on another company's roles
- Branches are optional: pass `branch_id` or `warehouse_id` to `AccountingService::createEntry`
- Documents can be in another currency: `currency` is null for the company's own, amounts are in the document's currency, `base_*` columns are in the company's. Journal entries, balances and reports use `base_*` only; convert with `MoneyHelper::convert`, settle with `MoneyHelper::release`
- Take goods out of stock with `StockIssueService::issue` and put them in at a known total cost with `StockReturnService::receive`: the value of the FIFO layers must always equal account 1030
- Planned manufacturing orders reserve their materials (computed from their lines, never stored): call `ReservationService::assertFree` before taking goods out for a sale, a transfer, a vendor return or an order; a manual stock out may take reserved goods
- Fixed assets own accounts 1110 and 1120: only `Assets` services post to them. Depreciation is cumulative (`depreciationBy(month)`), never a sum of rounded months
- Cancelled returns stay with `cancelled_on` set: relations such as `returnLines` leave them out, and any new query on `return_notes` or `pos_returns` must too
- Lists sort by `sort=name` or `sort=-name`, only by the names in the repository's `SORTS`; screens show them with `DataTable` (paged by the API) or `LocalTable` (arrives whole)
- Forms opened from a screen are a `FormDialog` inside a `Presence`; whatever deletes, cancels or posts asks first with `await confirm({…})` from `components/ui/confirm`, never `window.confirm`
- Parts of a screen are `PageTabs` (the open one is `?tab=` in the address); one of two or three short choices is a `Choice`; every menu of actions is an `ActionMenu` (`DataTable` shows one or two row actions as buttons, and makes the menu from three on)
- Each module has a colour (`--module-*` in `globals.css`) and an icon in `lib/nav.ts`; inside a `data-module` use `bg-module`, `text-module`, never the colour itself
- The first page of a big module is `ModuleOverview`: its data comes from `OverviewService` (`GET /api/overview/{module}`), its texts and links from `components/overview/modules.ts`
- While its data loads, a page shows a skeleton of its own shape made of the parts in `components/ui/skeletons.tsx`; when you change a page, change its skeleton. `AppLoader` is only for the first opening, and `PageMotion` moves every new page in
- A date or a month is a `DateField` (`month` for a month), never `<Input type="date">`; it takes and gives the same `2026-03-05`. A time is a `TimeField`, an amount of money in a form a `MoneyInput` (`components/CurrencyFields.tsx`), a password a `PasswordInput`. `<Input type="number">` draws our `NumberInput` (0-9 in every browser, `min`/`max`/`step` as usual), with `money` for an amount in a table (1,234,567.50; `MoneyInput` has it already), so read `e.target.value`, never `valueAsNumber`; a file is a `FileInput`
- Dates follow `APP_TIMEZONE` (Egypt by default): use `now()` and never SQL `CURDATE()`; in the frontend use `today()` from `lib/utils/dates`
- Soft deletes everywhere
- All PDFs generated via queued jobs (async)
- Double-entry accounting: every transaction creates balanced journal entries

## Coding Standards
- Controllers: thin (delegate to Service — 5-10 lines max)
- Services: all business logic
- Repositories: all DB queries (no raw queries in Services)
- API Resources: all responses transformed via Resource classes
- FormRequests: all validation in dedicated Request classes
- Never use `DB::` directly in Services (use Repository)
- All amounts: store as integer (cents), display formatted via helper

## Environment Variables
See `.env.example` — required: DB_*, REDIS_*, MAIL_*, FILESYSTEM_DISK, APP_KEY

## Module List
- **Auth** — users, roles, permissions (Spatie)
- **HR** — employees, departments, positions, attendance, leaves, payroll
- **Accounting** — chart of accounts, journal entries, AP/AR, bank reconciliation, currencies, reports
- **Inventory** — products, warehouses, stock movements, FIFO layers
- **Manufacturing** — bills of materials, manufacturing orders; uses the inventory permissions
- **CRM** — leads, opportunities by stage, dated follow-ups; uses the sales permissions, and a sales order wins its opportunity
- **Sales** — customers, quotations, sales orders, invoices, payments received
- **Purchasing** — vendors, purchase orders, GRN, vendor bills, payments made
- **POS** — sessions, transactions, payments, reconciliation
- **Assets** — fixed assets, monthly depreciation, sale and scrapping
- **Budgets** — yearly plan per account (company or branch), compared with actuals
- **Reports** — dashboard KPIs, financial statements, exports

## Key Helpers
- `money($cents)` — format integer cents to display string (e.g. 9999 → "99.99")
- `toCents($float)` — convert display value to cents integer

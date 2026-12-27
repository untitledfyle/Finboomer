# Personal Wealth & Expense Tracker — Product Specification

## 1. Visual Design System & App Shell
- **Brand Name:** `[YourBrand]` (placeholder; swap freely)
- **Typography:** Editorial serif wordmark (e.g., `Lora` or `Playfair Display`) + geometric sans-serif UI font (`Inter`) with `tabular-nums` for all monetary values.
- **Themes (Toggleable Light & Dark Mode):**
  - **Light Mode:** Warm off-white background (`#F7F5F0`), white sidebar/cards/inputs (`#FFFFFF`), thin neutral borders (`#E4E3DE`), deep forest green primary CTA & active accents (`#1E6F43`), pale sage active nav pill (`#E6F0EA`), dark charcoal text (`#181A18`).
  - **Dark Mode:** Deep olive-tinted charcoal canvas (`#101310`), elevated dark card surfaces (`#181C18`), crisp subtle borders (`#282D28`), emerald primary CTA (`#42A86C` / `#2E8B57`), dark green active nav pill (`#192B20`), crisp light text (`#F0F2F0` / `#9CA39C`).
  - **Semantic Colors:** Negative/expense/risky badge in red; positive/income/saved in green; Allocation bar segments in blue (Equity), teal (Debt), orange (Real Estate), amber (Commodities), slate (Cash & Savings).
- **Persistent Desktop Shell:**
  - **Fixed Left Sidebar (~240px):**
    - Brand wordmark
    - Full-width green **`+ Add`** split dropdown button: `Expense`, `Income`, `Transfer`, `Asset`, `Liability`, `Import statement`
    - Primary nav: `Overview`, `Wealth`, `Accounts`, `Money`, `Essentials`
    - `TOOLS` section: `Import`, `Calculators`, `What's New`, `Help`, `Settings`, `Install App` (green text / PWA action), `Feedback`
    - Bottom optional `Upgrade to Pro` promo card placeholder
  - **Top Header Bar (Right-aligned controls):**
    - Light/Dark theme toggle (Sun/Moon icon)
    - Privacy mode toggle (Eye icon — masks/blurs all currency numbers globally)
    - Notifications bell icon with unread count badge
    - User profile dropdown (avatar, name, menu)
- **Global UX Patterns:**
  - Responsive mobile drawer sidebar
  - Toast notifications (`Saved`, `Budget saved`, `Budget cleared`, `Entry deleted` with 1-click **`Undo`** action)
  - Clean empty states with primary & secondary CTAs on every page
  - Multi-currency support (default `AED`, selectable per item and converted/aggregated for totals)

---

## 2. Routes & Feature Inventory

### A. Authentication (`/login?mode=register` | `/login`)
- Centered dark card with wordmark and tagline: `"Know your true wealth at a glance"`
- `Continue with Google` OAuth button + `or use email` divider
- Register fields: `Name`, `Email`, `Password` (min 8 chars, show/hide eye toggle)
- Submit: `Create account` / toggle link `Already have an account? Sign in`
- Legal links: Terms of Service & Privacy Policy

### B. Overview (`/dashboard`)
- **Empty/Onboarding state:** `"Get set up in 4 steps"` checklist card with `X of 4 done` progress tracker:
  1. Add your main bank account → `Add account`
  2. Add this month's spending → `Add expense`
  3. Add your monthly expense (for runway calculation) → `Add expense` / configure profile
  4. Add one investment or savings → `Add asset`
  - Plus `Import a file` link
- **Populated state:** Summary KPI cards for Net Worth, Total Assets, Total Liabilities, Cash Flow, and quick links into Wealth/Money/Essentials.

### C. Wealth Section (Tabs: `Assets` | `Liabilities` | `Insights` | `Allocation`)

#### 1. Assets (`/assets`)
- Header: count (`N assets`), `Search...`, Grid/List view toggle, overflow menu, `+ Add Asset` button
- Filters: `Filter` (asset class, product type, or name), `Tags`, `Currency`, and Sort (`↑↓`)
- Empty state CTAs: `+ Add asset`, `Import from CSV`

#### 2. Add Asset Wizard (`/assets/new`)
- **Step 1 of 2:** Toggle `Asset` | `Liability`, search input (`Search types`), **COMMON** quick grid (8 cards):
  - `Direct Stock`, `Equity Mutual Fund`, `Physical Gold / Silver`, `Savings Account`, `Bank FD`, `Property`, `EPF / VPF`, `PPF`
- **ALL CATEGORIES** grouped grid (collapsible/selectable sub-types):
  - `Equity`, `Debt`, `Real Estate`, `Commodities`, `Cash & Savings`, `Crypto`, `Alternatives`, `+ Other`
- **Step 2 of 2 (Dynamic Form per Asset Type):**
  - Shared fields: `Name *`, `Currency`, `Current Value *`, `Held in account` dropdown (+ inline `+ Create account`), `Count this in your monthly investments?` (`Yes, count it` | `No, just track it`), collapsible `+ Add details (geography, tags, notes)`. Footer: `Cancel`, `Save`, `Save & Add`.
  - **Direct Stock:** `Link to Live Price` (ticker search placeholder), `No. of Shares`, `Avg. Purchase Price`, `Bought On`, auto-calc `Total Invested` = shares × price.
  - **Equity Mutual Fund:** `Link to Live Price`, `Units Held`, `Avg. NAV`, `Bought On`, auto-calc `Total Invested` = units × NAV.
  - **Physical Gold / Silver:** `Metal Type` (`Gold` | `Silver`), `Purity` (`24K` | `22K`), `Weight (grams)`, `Price per Gram`, `Bought On`, auto-calc `Total Invested` = weight × price/gram.
  - **Savings Account:** `Amount Deposited` (optional, tracks deposits vs interest earned).
  - **Bank FD:** `Principal Amount`, `Interest Rate (%)`, `Compounding` (`Monthly`/`Quarterly`/`Half-Yearly`/`Yearly`), `Investment Date`, `Maturity Date`, checkbox `Keep the value updated automatically` (auto-accrues daily from rate & dates).
  - **Property:** `Purchase Price`.
  - **EPF / VPF:** `Total Contributions`, link `Customize asset allocation split`.
  - **PPF:** `Total Contributions`.

#### 3. Liabilities (`/liabilities`)
- Header: `Export`, `+ Add Liability`
- Modal fields: `Name *`, `Type *` (Home Loan, Auto Loan, Personal Loan, Credit Card, etc.), `Currency`, `Outstanding Amount`, `Interest Rate (%)`, `Monthly EMI`, `Start Date *`, `Principal Amount`, `Due Date *`, `First EMI Date` (optional override), collapsible `More details`.

#### 4. Wealth Insights (`/wealth-insights`)
- Sub-tabs: **`Investments`** (gains, asset class breakdown, biggest holdings) | **`Snapshots`** (`?view=snapshots`)
- Snapshots features: `Add Past Entry`, `Take New Snapshot`, toggle series legend (`Net Worth`, `Assets`, `Liabilities`), historical line chart over time.

#### 5. Allocation (`/allocation`)
- Sub-tabs:
  - **`Asset Allocation`:** `Target Allocation` horizontal stacked bar (editable default split summing to 100%, e.g., Equity, Debt, Real Estate, Commodities, Cash & Savings) compared against actual holdings for rebalancing.
  - **`Geography`** (`?tab=geography`): Breakdown by country/region tags on assets.
  - **`Monthly SIP Plan`** (`?tab=sip`): Set monthly investment budget, add instruments with target % allocations, and track monthly SIP distribution.

### D. Accounts (`/accounts`)
- Header: `+ Add Account`
- Modal with 6-tile type selector (`Bank account`, `Credit card`, `Cash`, `Wallet`, `Broker`, `Other`) and type-specific fields:
  - **Bank account:** `Name *`, `Bank` (searchable/free-type), `Last 4`, `Opening Balance`, `More options`
  - **Credit card:** `Name *`, `Issuer`, `Last 4`, `Opening Outstanding`, `Credit Limit` (renders utilization bar on card), `More options`
  - **Cash / Other:** `Name *`, `Opening Balance`, `More options`
  - **Wallet:** `Name *`, `Provider`, `Last 4`, `Opening Balance`, `More options`
  - **Broker:** `Name *`, `Broker`, `Uninvested cash` (separate from holdings value), `More options`

### E. Money Section (Tabs: `Transactions` | `Budget` | `Insights` | `Settings`)

#### 1. Transactions (`/transactions`)
- Header: count, `Search...`, `Export`, green `+ Add` dropdown (`Add Expense`, `Add Income`, `Record Transfer`, `Import from CSV`, `Manage recurring templates`)
- Filters: segmented `Expense` | `Income` | `Transfer` | `All`, period selector `< This Month >`, sync status indicator
- Summary bar: `TOTAL` (e.g., `-AED 2,000` in red for expenses) for active filter/period
- Table columns: Checkbox, `DATE ↑`, `CATEGORY` (colored icon badge), `AMOUNT`, `DESCRIPTION`, `ACCOUNT`, Row Actions (Duplicate, Edit, Delete with Undo toast)

#### 2. Add Expense / Income (`/expenses/new`)
- Toggle: `Expense` | `Income`
- `DETAILS`: `Amount` + `Currency`, `Account` dropdown (or inline `Add your first account` link if empty), `Date`, `Category` picker chip
- `NOTES`: `Description`, `Tags` (comma-separated), `Note`
- Footer: `Cancel`, `+ Save & next`, dynamic `Save [CUR] [Amount]` button, and `Add several at once →` bulk mode link
- **Category Picker Modal** (searchable grid + `+` create category) with **22 default categories:**
  1. Housing & Rent  2. Food & Dining  3. Groceries  4. Transport
  5. Healthcare  6. Education  7. Insurance  8. EMI & Loans
  9. Loan Interest  10. Entertainment  11. Utilities  12. Shopping
  13. Investment  14. Travel & Vacations  15. Subscriptions  16. Personal Care
  17. Transfers & Remittance  18. Credit Card Payment  19. Taxes  20. Cash Withdrawal
  21. Childcare  22. Other Expense

#### 3. Budget (`/budget`)
- Month navigator `< December 2026 >`
- **Edit Mode:** `Auto-suggest` (averages past expense history; shows inline warning toast if insufficient data), `Copy from last month`, category rows with numeric budget input & delete trash icon, `+ Add categories` pill selector (+ `+ New category`, `Manage categories`), Total row, `Cancel` / `Save budget` / `Save changes`
- **View Mode:** Summary card showing `Spent this month`, total spent vs planned, overall progress bar (`X% of plan used`, `Day D of M`, `AED X left in plan`), `Edit` button, and per-category progress bars.

#### 4. Money Insights (`/money/insights`)
- Period selector: `This Month` | `Last Mo` | `3M` | `YTD` | `Custom`
- Top KPI cards: `Total Income`, `Total Expenses`, `Total Invested` (with % change vs prior period)
- Category spending breakdown chart/empty state + collapsible `Lifetime totals` accordion (`Income`, `Expenses`, `Invested`, `Saved` + savings rate %)

#### 5. Money Settings (`/money/settings`)
- **Automation:**
  - `Recurring payments` (`/money/settings/recurring`): recurring templates (rent, salary, subscriptions) confirmed when due.
  - `Categorisation rules` (`/money/settings/rules`): tabs `Expense` | `Income`, comma-separated keyword matchers (e.g., `netflix, spotify, hbo`) mapped to a category applied automatically on import.
- **Categories:** Custom category manager + `Excluded from totals` list (defaults: `Investment`, `Credit Card Payment`).

### F. Essentials Section (Tabs: `Essentials` | `Goals`)

#### 1. Essentials / Financial Health Check (`/essentials`)
- Collapsible **`Financial Profile`** form: `Age`, `Monthly Income`, `Monthly Expense`, `Monthly Savings`, `Save`
- **`OVERALL HEALTH SCORE`** card (0–10 score + status label like `Needs Attention`, calculated dynamically once monthly expense is entered)
- **4 Metric Cards:**
  1. **Emergency Fund:** Liquid assets (`Cash & Savings + FD & RD + Liquid/Debt Funds`), `RUNWAY` bar in months with `3m`, `6m`, `12m+` markers, Risky/Healthy badge
  2. **Savings Rate:** Quick inline `Monthly income` input / computed `%` savings rate
  3. **Term Insurance:** `YOUR COVER` input vs `IDEAL COVER` (using configurable income/expense-net-worth formula) + Risky/Healthy badge
  4. **Health Insurance:** Inline editable `DEPENDENTS` count (`0 people` → `N people`), `YOUR COVER` input, `RECOMMENDED` (`Min` & `Good`), expandable **`Coverage Adequacy Breakdown`** with 4 tiers (`Minimum`, `Good`, `Ideal`, `Super top-up`) and practical checklist tips.

#### 2. Goals (`/goals`)
- Header: `N active goals`, `Export`, `+ New Goal`
- **New Goal Modal:**
  - `Template` presets: `Retirement Corpus` (50,000,000), `Home Purchase` (10,000,000), `Emergency Fund` (500,000), `Bike Purchase` (200,000)
  - Fields: `Goal Name *`, `Target Amount *`, `Currency`, checkbox `Work out the amount with inflation`, `Target Date *` (default +10 yrs), collapsible `More options: what to track, notes`.

### G. Bulk Import (`/import`)
- Top toggle: **`Assets`** | **`Income & Expenses`**
- **Assets:**
  - Sub-tabs: `Import from Broker` (drag-and-drop CSV/Excel/PDF up to 35 rows, searchable broker selector supporting CSV presets like Zerodha, Groww, INDmoney, Upstox, ICICI Direct, CDSL, Angel One, Interactive Brokers, Kuvera, Wealthsimple, Dhan, etc.) | `Standard Import` (download CSV template + default asset class dropdown + `.csv`/`.xlsx` upload up to 500 rows)
  - Mode toggle: `Append` | `Update by Name`
- **Income & Expenses:**
  - Sub-tabs: `Import from Bank` (drag-and-drop CSV/Excel/PDF up to 2,000 rows, bank selector grouped by country: India, Canada, Netherlands, etc. — e.g., HDFC, SBI, ICICI, Axis, IDFC FIRST, Kotak, PNB, BHIM UPI, RBC, CIBC, ABN AMRO, Revolut) | `Standard Import`:
    - Step 1: Choose Account
    - Step 2: Download CSV Template with columns: `date, description, amount, currency, type, category, account, from_account, to_account, notes, tags`
    - Step 3: Parsing rules (`type` accepts `IN`/`INCOME`/`CR`/`CREDIT`, `OUT`/`EXPENSE`/`DR`/`DEBIT`, `TRANSFER`; auto-map aliases `narration`, `particulars`, `debit`; `;`-separated tags; auto-categorize blank categories via Categorisation Rules)
    - Step 4: Upload `.csv`/`.tsv` (max 500 rows)
- **`Recent Imports`** accordion with 1-click **Undo batch** rollback.

### H. Additional Sidebar Routes (Scaffold Cleanly)
- `Calculators` (SIP, Compound Interest, EMI, Emergency Fund, Retirement calculators)
- `What's New`, `Help`, `Settings` (base currency, date format, privacy defaults, export/delete all data), `Feedback`, `Install App` (PWA manifest + install prompt). *(Not opened in recording; scaffold clean, functional pages matching the design system.)*

---

## 3. Core Data Entities
- `users`, `financial_profiles`
- `accounts` (type, name, institution, last4, opening_balance, credit_limit, currency, metadata)
- `assets` (category, product_type, name, currency, quantity, unit_price, invested_amount, current_value, bought_on, account_id, count_in_monthly, interest_rate, compounding, maturity_date, auto_update, geography, tags, notes, metal_type, purity)
- `liabilities` (name, type, currency, principal_amount, outstanding_amount, interest_rate, monthly_emi, start_date, due_date, first_emi_date)
- `wealth_snapshots` (date, net_worth, total_assets, total_liabilities)
- `allocation_targets` (asset_class, target_pct) & `sip_plan_items` (instrument, target_pct, monthly_budget)
- `categories` (name, type, icon, color, is_default, excluded_from_totals)
- `transactions` (type, amount, currency, date, category_id, account_id, from_account_id, to_account_id, description, tags, notes, import_batch_id)
- `budgets` (month_year, category_id, planned_amount)
- `recurring_payments` & `categorisation_rules`
- `goals` (template, name, target_amount, currency, inflation_adjusted, target_date, tracked_asset_ids, notes)
- `import_batches` (source_type, file_name, row_count, created_at)
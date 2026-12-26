/** Words that come from the API as codes: statuses, types, and the records and fields in the activity log. */
export const TERMS: Record<string, string> = {
  // Statuses
  draft: 'Draft', sent: 'Sent', accepted: 'Accepted', rejected: 'Rejected', confirmed: 'Confirmed', invoiced: 'Invoiced',
  unpaid: 'Unpaid', partial: 'Partial', paid: 'Paid', cancelled: 'Cancelled', posted: 'Posted',
  partially_received: 'Partially received', received: 'Received', pending: 'Pending', approved: 'Approved',
  overdue: 'Overdue', open: 'Open', closed: 'Closed', completed: 'Completed', voided: 'Voided',
  active: 'Active', inactive: 'Inactive', terminated: 'Terminated', sold: 'Sold', scrapped: 'Scrapped',
  new: 'New', contacted: 'Contacted', converted: 'Became a customer', lost: 'Lost', won: 'Won',
  planned: 'Planned', done: 'Done',
  qualified: 'Serious', proposal: 'Offer sent', negotiation: 'Negotiating',

  // What happened to a record
  created: 'Created', updated: 'Changed', deleted: 'Deleted',

  // Types
  cash: 'Cash', bank: 'Bank transfer', cheque: 'Cheque', card: 'Card',
  asset: 'Asset', liability: 'Liability', equity: 'Equity', income: 'Income', expense: 'Expense',
  manual: 'Manual', sale: 'Sale', purchase: 'Purchase', payment: 'Payment', receipt: 'Receipt voucher', pos: 'POS',
  payroll: 'Payroll', opening: 'Opening', inventory: 'Inventory', return: 'Return', credit: 'Credit', debit: 'Debit',
  in: 'In', out: 'Out', transfer: 'Transfer', transfer_in: 'Transfer in', transfer_out: 'Transfer out',
  present: 'Present', absent: 'Absent', leave: 'Leave', late: 'Late',
  earning: 'Earning', deduction: 'Deduction',
  customer: 'Customer', vendor: 'Vendor', employee: 'Employee',
  call: 'Call', meeting: 'Meeting', message: 'Message',
  walk_in: 'Walked in', website: 'Website', social_media: 'Social media', referral: 'Someone told them', exhibition: 'Exhibition',

  // Parts of a salary
  base_salary: 'Base salary', social_insurance: 'Social insurance', payroll_tax: 'Payroll tax', absence: 'Absence',
  advance: 'Advance repayment', bonus: 'Bonus', overtime: 'Overtime', penalty: 'Penalty',

  // Records in the activity log
  invoice: 'Invoice', quotation: 'Quotation', sales_order: 'Sales order', voucher: 'Voucher', return_note: 'Return',
  purchase_order: 'Purchase order', goods_received_note: 'Goods received', vendor_bill: 'Vendor bill',
  journal_entry: 'Journal entry', payroll_run: 'Payroll', payroll_item: 'Salary addition or deduction',
  fixed_asset: 'Fixed asset', budget: 'Budget', bom: 'Bill of materials', manufacturing_order: 'Manufacturing order', lead: 'Lead', opportunity: 'Opportunity', depreciation_run: 'Depreciation', bank_account: 'Bank account', bank_statement: 'Bank statement',
  pos_session: 'POS session', pos_transaction: 'POS sale', pos_return: 'POS return', product: 'Product',
  account: 'Account', stock_movement: 'Stock movement', company: 'Company settings', branch: 'Branch', leave_request: 'Leave request',

  // Fields in the activity log
  name: 'Name', email: 'Email', phone: 'Phone', code: 'Code', type: 'Type', status: 'Status', date: 'Date',
  due_date: 'Due date', valid_until: 'Valid until', cancelled_on: 'Cancelled on', number: 'Number',
  invoice_number: 'Number', bill_number: 'Number', transaction_number: 'Number', return_number: 'Number',
  reference: 'Reference', description: 'Description', notes: 'Notes', method: 'Method', amount: 'Amount',
  subtotal: 'Total before VAT', discount: 'Discount', tax: 'VAT', total: 'Total', paid_amount: 'Paid amount',
  credited_amount: 'Returned', applied_amount: 'Credit used', lines: 'Lines', party: 'Party', warehouse: 'Warehouse',
  cash_account: 'Cash or bank account', counter_account: 'Account', parent: 'Parent account',
  is_cash: 'Cash or bank account', is_active: 'Active', is_opening: 'Opening',
  credit_limit: 'Credit limit', payment_terms_days: 'Payment terms (days)',
  bank_name: 'Bank name', account_number: 'Account number', iban: 'IBAN', file_name: 'File',
  opening_balance: 'Opening balance', closing_balance: 'Closing balance',
  sku: 'SKU', barcode: 'Barcode', unit_of_measure: 'Unit', reorder_point: 'Reorder point', cost_price: 'Cost price',
  selling_price: 'Selling price', tax_rate: 'VAT %', qty: 'Quantity', cost_per_unit: 'Unit cost',
  national_id: 'National ID', department: 'Department', position: 'Position', hire_date: 'Hire date', user: 'User',
  leave_type: 'Leave type', from_date: 'From', to_date: 'To', approved_by: 'Approved by',
  month: 'Month', year: 'Year', paid_from: 'Paid from', category: 'Category', is_auto: 'Automatic',
  opened_by: 'Opened by', closed_by: 'Closed by', opened_at: 'Opened', closed_at: 'Closed at',
  opening_float: 'Opening float', expected_cash: 'Expected cash', actual_cash: 'Counted cash', grn: 'Goods received',
  currency: 'Currency', exchange_rate: 'Exchange rate', address: 'Address', tax_number: 'Tax number', logo_path: 'Logo',
  social_insurance_rate: 'Social insurance %', payroll_tax_rate: 'Payroll tax %', deduct_absences: 'Deduct absences',
  working_days_per_month: 'Working days per month', fiscal_year_start_month: 'First month of the financial year',
  pos_session_id: 'POS session', pos_transaction_id: 'POS sale', balance: 'Balance',
  source: 'Source', purchase_date: 'Purchase date', recorded_on: 'In the books from', cost: 'Cost', serial_number: 'Serial number',
  salvage_value: 'Value at the end', opening_depreciation: 'Depreciation already taken', life_months: 'Life in months',
  depreciation_from: 'First month of depreciation', disposed_on: 'Sold or scrapped on', sale_price: 'Price', sale_tax: 'VAT on the sale',
  land: 'Land', building: 'Building', vehicle: 'Vehicle', machinery: 'Machinery', computer: 'Computers and devices', furniture: 'Furniture',
  other: 'Other', owned: 'Already owned',
  year_start: 'Financial year', revenue: 'Revenue', expenses: 'Expenses',
  labour_cost: 'Work and running costs', reserve_materials: 'Materials reserved', material_cost: 'Materials', produced_qty: 'Quantity made', done_on: 'Done on',
  company_name: 'Company', assigned_to: 'Responsible', title: 'What they want', stage: 'Stage', expected_on: 'Expected to close on',
  closed_on: 'Closed on', lost_reason: 'Why it was lost',
  opening_date: 'Opening date', opening_entry: 'Opening entry', reference_type: 'Source', party_type: 'Party type',
};

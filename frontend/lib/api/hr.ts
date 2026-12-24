import client from './client';

export interface DepartmentPayload {
  name: string;
  manager_id?: number | null;
}

export interface PositionPayload {
  name: string;
  department_id: number;
}

export interface EmployeePayload {
  name: string;
  national_id?: string | null;
  department_id?: number | null;
  position_id?: number | null;
  hire_date?: string | null;
  base_salary: number;
  status?: 'active' | 'inactive' | 'terminated';
}

export interface LeaveTypePayload {
  name: string;
  days_allowed_per_year: number;
}

export interface LeaveRequestPayload {
  employee_id: number;
  leave_type_id: number;
  from_date: string;
  to_date: string;
  notes?: string;
}

export interface RunPayrollPayload {
  month: number;
  year: number;
}

/** What a user can add to a draft payroll. */
export type PayrollAddition = 'bonus' | 'overtime' | 'penalty' | 'advance';

export interface PayrollItem {
  id: number;
  employee_id: number;
  employee?: { id: number; name: string };
  type: 'earning' | 'deduction';
  category: PayrollAddition | 'base' | 'absence' | 'insurance' | 'tax';
  /** Calculated, so it cannot be removed. */
  is_auto: boolean;
  description: string;
  amount: number; // cents
}

export interface PayrollRun {
  id: number;
  month: number;
  year: number;
  status: 'draft' | 'approved' | 'paid';
  paid_from: 'cash' | 'bank' | null;
  items?: PayrollItem[];
}

export interface PayrollItemPayload {
  employee_id: number;
  category: PayrollAddition;
  amount: number; // cents
  description?: string;
}

export interface PayrollSettings {
  social_insurance_rate: number;
  payroll_tax_rate: number;
  deduct_absences: boolean;
  working_days_per_month: number;
}

/** Amounts in cents. */
export interface Payslip {
  month: number;
  year: number;
  status: PayrollRun['status'];
  paid_from: PayrollRun['paid_from'];
  employee: { id: number; name: string; national_id: string | null; department: string | null; position: string | null };
  items: PayrollItem[];
  earnings: number;
  deductions: number;
  net: number;
  company: { name: string; address: string | null; currency: string; logo: string | null };
}

const payrollRun = (r: { data: { data: PayrollRun } }) => r.data.data;

export const hrApi = {
  getDepartments: () => client.get('/hr/departments'),
  getDepartment:  (id: number) => client.get(`/hr/departments/${id}`),
  createDepartment: (data: DepartmentPayload) => client.post('/hr/departments', data),
  updateDepartment: (id: number, data: Partial<DepartmentPayload>) => client.put(`/hr/departments/${id}`, data),
  deleteDepartment: (id: number) => client.delete(`/hr/departments/${id}`),

  getPositions: () => client.get('/hr/positions'),
  getPosition:  (id: number) => client.get(`/hr/positions/${id}`),
  createPosition: (data: PositionPayload) => client.post('/hr/positions', data),
  updatePosition: (id: number, data: Partial<PositionPayload>) => client.put(`/hr/positions/${id}`, data),
  deletePosition: (id: number) => client.delete(`/hr/positions/${id}`),

  getEmployees: () => client.get('/hr/employees'),
  getEmployee:  (id: number) => client.get(`/hr/employees/${id}`),
  createEmployee: (data: EmployeePayload) => client.post('/hr/employees', data),
  updateEmployee: (id: number, data: Partial<EmployeePayload>) => client.put(`/hr/employees/${id}`, data),
  deleteEmployee: (id: number) => client.delete(`/hr/employees/${id}`),

  getAttendance: (params: { employee_id: number; month?: string }) =>
    client.get('/hr/attendance', { params }),
  clockIn:  (employee_id: number) => client.post('/hr/attendance/clock-in', { employee_id }),
  clockOut: (employee_id: number) => client.post('/hr/attendance/clock-out', { employee_id }),
  manualAttendance: (data: Record<string, unknown>) => client.post('/hr/attendance/manual', data),

  getLeaveTypes:  () => client.get('/hr/leaves/types'),
  createLeaveType: (data: LeaveTypePayload) => client.post('/hr/leaves/types', data),
  updateLeaveType: (id: number, data: LeaveTypePayload) => client.put(`/hr/leaves/types/${id}`, data),
  deleteLeaveType: (id: number) => client.delete(`/hr/leaves/types/${id}`),

  getLeaves:    () => client.get('/hr/leaves'),
  createLeave:  (data: LeaveRequestPayload) => client.post('/hr/leaves', data),
  approveLeave: (id: number) => client.put(`/hr/leaves/${id}/approve`, {}),
  rejectLeave:  (id: number) => client.put(`/hr/leaves/${id}/reject`, {}),

  getPayrolls: () => client.get<{ data: PayrollRun[] }>('/hr/payroll').then((r) => r.data.data),
  getPayroll:  (id: number) => client.get<{ data: PayrollRun }>(`/hr/payroll/${id}`).then(payrollRun),
  runPayroll:  (data: RunPayrollPayload) => client.post<{ data: PayrollRun }>('/hr/payroll/run', data).then(payrollRun),
  recalculatePayroll: (id: number) => client.post<{ data: PayrollRun }>(`/hr/payroll/${id}/recalculate`, {}).then(payrollRun),
  addPayrollItem: ({ id, data }: { id: number; data: PayrollItemPayload }) =>
    client.post<{ data: PayrollRun }>(`/hr/payroll/${id}/items`, data).then(payrollRun),
  removePayrollItem: ({ id, itemId }: { id: number; itemId: number }) =>
    client.delete<{ data: PayrollRun }>(`/hr/payroll/${id}/items/${itemId}`).then(payrollRun),
  approvePayroll: ({ id, paidFrom }: { id: number; paidFrom: 'cash' | 'bank' }) =>
    client.post<{ data: PayrollRun }>(`/hr/payroll/${id}/approve`, { paid_from: paidFrom }).then(payrollRun),
  getPayslip: (runId: number, employeeId: number) =>
    client.get<{ data: Payslip }>(`/hr/payroll/${runId}/payslip/${employeeId}`).then((r) => r.data.data),
  getPayrollSettings: () => client.get<{ data: PayrollSettings }>('/hr/payroll/settings').then((r) => r.data.data),
  updatePayrollSettings: (data: PayrollSettings) => client.put('/hr/payroll/settings', data),
};

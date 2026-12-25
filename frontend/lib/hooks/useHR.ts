'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Filters } from '../api/list';
import { useList, useOptions } from './useList';
import {
  hrApi,
  type DepartmentPayload,
  type EmployeePayload,
  type LeaveTypePayload,
  type PayrollRun,
  type PositionPayload,
  type LeaveRequestPayload,
} from '../api/hr';

export function useDepartments() {
  return useQuery({
    queryKey: ['departments'],
    queryFn: () => hrApi.getDepartments().then((r) => r.data.data),
  });
}

export function usePositions() {
  return useQuery({
    queryKey: ['positions'],
    queryFn: () => hrApi.getPositions().then((r) => r.data.data),
  });
}

export const useEmployees = (filters: Filters) => useList('employees', '/hr/employees', filters);

export const useEmployeeOptions = () => useOptions('employees', '/hr/employees');

export function useEmployee(id: number) {
  return useQuery({
    queryKey: ['employees', id],
    queryFn: () => hrApi.getEmployee(id).then((r) => r.data.data),
    enabled: !!id,
  });
}

export function useCreateEmployee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: EmployeePayload) => hrApi.createEmployee(data).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['employees'] }),
  });
}

export function useUpdateEmployee(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<EmployeePayload>) =>
      hrApi.updateEmployee(id, data).then((r) => r.data.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employees'] });
      qc.invalidateQueries({ queryKey: ['employees', id] });
    },
  });
}

export function useDeleteEmployee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => hrApi.deleteEmployee(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['employees'] }),
  });
}

export function useAttendance(employeeId: number, month: string) {
  return useQuery({
    queryKey: ['attendance', employeeId, month],
    queryFn: () =>
      hrApi.getAttendance({ employee_id: employeeId, month }).then((r) => r.data.data),
    enabled: !!employeeId,
  });
}

export function useLeaveTypes() {
  return useQuery({
    queryKey: ['leaveTypes'],
    queryFn: () => hrApi.getLeaveTypes().then((r) => r.data.data),
  });
}

export const useLeaves = (filters: Filters) => useList('leaves', '/hr/leaves', filters);

export function useCreateLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: LeaveRequestPayload) =>
      hrApi.createLeave(data).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leaves'] }),
  });
}

export function useApproveLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => hrApi.approveLeave(id).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leaves'] }),
  });
}

export function useRejectLeave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => hrApi.rejectLeave(id).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leaves'] }),
  });
}

export const usePayrolls = (filters: Filters) => useList<PayrollRun>('payrolls', '/hr/payroll', filters);

export const usePayroll = (id: number) =>
  useQuery({ queryKey: ['payrolls', id], queryFn: () => hrApi.getPayroll(id), enabled: !!id });

export const usePayslip = (runId: number, employeeId: number) =>
  useQuery({ queryKey: ['payrolls', runId, 'payslip', employeeId], queryFn: () => hrApi.getPayslip(runId, employeeId) });

export const usePayrollSettings = () => useQuery({ queryKey: ['payroll-settings'], queryFn: hrApi.getPayrollSettings });

function usePayrollMutation<T, R>(mutationFn: (data: T) => Promise<R>, key = 'payrolls') {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => { qc.invalidateQueries({ queryKey: [key] }); } });
}

export const useRunPayroll = () => usePayrollMutation(hrApi.runPayroll);
export const useRecalculatePayroll = () => usePayrollMutation(hrApi.recalculatePayroll);
export const useAddPayrollItem = () => usePayrollMutation(hrApi.addPayrollItem);
export const useRemovePayrollItem = () => usePayrollMutation(hrApi.removePayrollItem);
export const useApprovePayroll = () => usePayrollMutation(hrApi.approvePayroll);
export const useCancelPayroll = () => usePayrollMutation(hrApi.cancelPayroll);
export const useUpdatePayrollSettings = () => usePayrollMutation(hrApi.updatePayrollSettings, 'payroll-settings');

// ── Departments & positions ─────────────────────────────────────────────────

export function useCreateDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: DepartmentPayload) => hrApi.createDepartment(data).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['departments'] }),
  });
}

export function useDeleteDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => hrApi.deleteDepartment(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['departments'] }),
  });
}

export function useCreatePosition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: PositionPayload) => hrApi.createPosition(data).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['positions'] }),
  });
}

export function useDeletePosition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => hrApi.deletePosition(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['positions'] }),
  });
}

// ── Leave types ─────────────────────────────────────────────────────────────

export function useCreateLeaveType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: LeaveTypePayload) => hrApi.createLeaveType(data).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leaveTypes'] }),
  });
}

// ── Attendance ──────────────────────────────────────────────────────────────

export function useClockIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: number) => hrApi.clockIn(employeeId).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['attendance'] }),
  });
}

export function useClockOut() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (employeeId: number) => hrApi.clockOut(employeeId).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['attendance'] }),
  });
}

export function useManualAttendance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => hrApi.manualAttendance(data).then((r) => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['attendance'] }),
  });
}

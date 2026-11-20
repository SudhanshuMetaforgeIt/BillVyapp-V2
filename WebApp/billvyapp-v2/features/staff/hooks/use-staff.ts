'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useScopedQuery } from '@/hooks/use-scoped-query';
import { invalidateAfter } from '@/lib/query-invalidation';
import { createStaff, fetchAdminStaff, updateStaff } from '../services/staff.service';
import type { CreateStaffPayload, StaffFilterState, UpdateStaffPayload } from '../types/staff.types';

export function useAdminStaff(filters: Partial<StaffFilterState> = {}) {
  return useScopedQuery(['admin-staff', filters], () => fetchAdminStaff(filters), {
    capability: 'users.read',
    staleTime: 30_000,
  });
}

export function useCreateStaff() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateStaffPayload) => createStaff(payload),
    onSuccess: () => {
      void invalidateAfter(queryClient, 'dashboard');
      void queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey.some((segment) => ['admin-staff', 'billing-staff', 'users', 'audit'].includes(String(segment))),
      });
    },
  });
}

export function useUpdateStaff() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: UpdateStaffPayload & { id: string }) => updateStaff(id, payload),
    onSuccess: () => {
      void invalidateAfter(queryClient, 'dashboard');
      void queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey.some((segment) => ['admin-staff', 'billing-staff', 'users', 'audit'].includes(String(segment))),
      });
    },
  });
}

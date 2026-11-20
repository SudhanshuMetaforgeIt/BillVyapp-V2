'use client';
import dynamic from 'next/dynamic';

import { useState } from 'react';
import { useAdminStaff } from '../hooks/use-staff';
import { StaffStats } from './staff-stats';
import { StaffFilters } from './staff-filters';
import { StaffTable } from './staff-table';
import { StaffSidebar } from './staff-sidebar';
const LazyCreateStaffDialog = dynamic(() => import('./create-staff-dialog').then((module) => module.CreateStaffDialog), { loading: () => <p role="status">Opening dialog…</p> });
function CreateStaffDialog(props: import('react').ComponentProps<typeof import('./create-staff-dialog').CreateStaffDialog>) {
  return props.isOpen ? <LazyCreateStaffDialog {...props} /> : null;
}
const LazyStaffDetailsDialog = dynamic(() => import('./staff-details-dialog').then((module) => module.StaffDetailsDialog), { loading: () => <p role="status">Opening dialog…</p> });
function StaffDetailsDialog(props: import('react').ComponentProps<typeof import('./staff-details-dialog').StaffDetailsDialog>) {
  return props.isOpen ? <LazyStaffDetailsDialog {...props} /> : null;
}
const EditStaffDialog = dynamic(() => import('./edit-staff-dialog').then(module => module.EditStaffDialog));
import type { StaffFilterState, StaffItem } from '../types/staff.types';

export function StaffPageView() {
  const [filters, setFilters] = useState<StaffFilterState>({
    search: '',
    statusTab: 'ALL',
    branchId: 'all',
    roleId: 'all',
    status: 'all',
    page: 1,
    limit: 10,
  });

  const { data, isLoading } = useAdminStaff(filters);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffItem | null>(null);
  const [viewingStaff, setViewingStaff] = useState<StaffItem | null>(null);

  const handleFiltersChange = (updated: Partial<StaffFilterState>) => {
    setFilters((prev) => ({ ...prev, ...updated }));
  };

  const staff = data?.staff || [];
  const stats = data?.stats || {
    totalStaff: 0,
    activeStaff: 0,
    activeStaffPct: 0,
    onLeave: null,
    onLeavePct: null,
    inactiveStaff: 0,
    inactiveStaffPct: 0,
    totalPayrollThisMonth: 0,
  };
  const roleDistribution = data?.roleDistribution || [];
  const branches = data?.branches || [];
  const roles = data?.roles || [];

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-white">
          Staff
        </h1>
        <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
          Manage your staff members and their roles across branches.
        </p>
      </div>

      {/* Top 5 Metric Cards */}
      <StaffStats stats={stats} loading={isLoading} />

      {/* Main 2-Column Content Grid */}
      <div className="app-staff-layout grid gap-6">
        {/* Left Section (Table & Filters) - 8 cols */}
        <div className="min-w-0 space-y-5">
          <StaffFilters
            filters={filters}
            onChange={handleFiltersChange}
            branches={branches}
            roles={roles}
            onAddStaff={() => setIsCreateOpen(true)}
          />

          <StaffTable
            staff={staff}
            total={data?.total || 0}
            currentPage={filters.page}
            totalPages={data?.totalPages || 1}
            limit={filters.limit}
            loading={isLoading}
            onPageChange={(p) => handleFiltersChange({ page: p })}
            onLimitChange={(l) => handleFiltersChange({ limit: l, page: 1 })}
            onAddStaff={() => setIsCreateOpen(true)}
            onEditStaff={(m) => setEditingStaff(m)}
            onViewStaff={(m) => setViewingStaff(m)}
          />
        </div>

        {/* Right Section (Sidebar with Donut & Roles) - 4 cols */}
        <div className="app-staff-aside min-w-0">
          <StaffSidebar
            stats={stats}
            roleDistribution={roleDistribution}
            onAddStaff={() => setIsCreateOpen(true)}
            onAttendance={() => {
              // Quick filter or redirect
              handleFiltersChange({ statusTab: 'ACTIVE', page: 1 });
            }}
          />
        </div>
      </div>

      {/* Add Staff Modal */}
      <CreateStaffDialog
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        branches={branches}
        roles={roles}
      />

      {editingStaff && <EditStaffDialog key={editingStaff.id} staff={editingStaff} branches={branches} roles={roles} onClose={() => setEditingStaff(null)} />}

      {/* Staff Details Modal */}
      <StaffDetailsDialog
        key={viewingStaff?.id ?? 'closed'}
        staff={viewingStaff}
        isOpen={!!viewingStaff}
        onClose={() => setViewingStaff(null)}
      />
    </div>
  );
}

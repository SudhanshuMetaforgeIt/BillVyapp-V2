'use client';

import { RowActionsMenu } from '@/components/data/row-actions-menu';
import { getBusinessRegion } from '@/lib/business-region';
import { getCurrencySymbol } from '@/lib/business-region';

import { SelectInput } from '@/components/data/form-fields';

import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Receipt,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SectionEmptyState } from '@/components/layout/section-states';
import type { CustomerItem } from '../../types/admin-customers.types';

type CustomersTableProps = {
  customers: CustomerItem[];
  total: number;
  currentPage: number;
  totalPages: number;
  limit: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  onAddCustomer: () => void;
  onViewCustomer: (customer: CustomerItem) => void;
  onViewCustomerBills?: (customer: CustomerItem) => void;
};

const AVATAR_COLORS = [
  'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
];

export function AdminCustomersTable({
  customers,
  total,
  currentPage,
  totalPages,
  limit,
  loading,
  onPageChange,
  onLimitChange,
  onAddCustomer,
  onViewCustomer,
  onViewCustomerBills,
}: CustomersTableProps) {
  const formatINR = (val: number) => {
    return new Intl.NumberFormat(getBusinessRegion().locale, {
      style: 'currency',
      currency: getBusinessRegion().currency,
      maximumFractionDigits: 0,
    }).format(val);
  };

  const startRecord = total > 0 ? (currentPage - 1) * limit + 1 : 0;
  const endRecord = Math.min(currentPage * limit, total);

  return (
    <div className="app-porcelain-surface app-panel rounded-xl border border-stone-200/80 bg-white shadow-xs overflow-hidden dark:border-stone-800 dark:bg-stone-900">
      {customers.length === 0 && !loading ? (
        <div className="py-16 text-center">
          <SectionEmptyState
            title="No customers found"
            message="No customers match your search criteria or none have registered yet."
          />
          <div className="mt-5 flex justify-center">
            <Button
              type="button"
              onClick={onAddCustomer}
              className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold h-9 px-4 rounded-lg shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Add New Customer</span>
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div
            tabIndex={0}
            role="region"
            aria-label="Customer records"
            className="app-records-table-scroll app-table-scroll"
          >
            <table className="app-records-table app-admin-customers-table w-full text-left text-xs border-collapse">
              <colgroup>
                <col className="w-[20%]" /><col className="w-[11%]" /><col className="w-[15%]" /><col className="w-[11%]" />
                <col className="w-[7%]" /><col className="w-[10%]" /><col className="w-[10%]" /><col className="w-[8%]" /><col className="w-[8%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-stone-200/80 bg-stone-50/70 text-[11px] font-semibold text-stone-600 dark:border-stone-800 dark:bg-stone-800/50 dark:text-stone-400">
                  <th className="px-4 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Mobile</th>
                  <th className="px-4 py-3.5">Email</th>
                  <th className="px-4 py-3.5">Branch</th>
                  <th className="px-4 py-3.5 text-center">Total Bills</th>
                  <th className="px-4 py-3.5 text-right">
                    Total Spent ({getCurrencySymbol()})
                  </th>
                  <th className="px-4 py-3.5 text-center">Last Visit</th>
                  <th className="px-4 py-3.5 text-center">Status</th>
                  <th className="px-4 py-3.5 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800/80">
                {customers.map((c, idx) => {
                  const avatarColor = AVATAR_COLORS[idx % AVATAR_COLORS.length];
                  return (
                    <tr
                      key={c.id}
                      className="transition-colors hover:bg-stone-50/70 dark:hover:bg-stone-800/40"
                    >
                      {/* Customer Avatar & Name */}
                      <td data-label="Customer" className="px-4 py-3.5">
                        <div className="app-customer-identity flex items-center gap-3">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarColor}`}
                          >
                            {c.initials}
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onViewCustomer(c)}
                              className="app-customer-name font-semibold text-stone-900 hover:text-amber-600 dark:text-white dark:hover:text-amber-400 text-left"
                            >
                              {c.name}
                            </button>
                            <div className="text-[11px] text-stone-400">
                              {c.joinedDate}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Mobile */}
                      <td data-label="Mobile" className="px-4 py-3.5 text-stone-700 dark:text-stone-300 whitespace-nowrap">
                        {c.phone}
                      </td>

                      {/* Email */}
                      <td data-label="Email" className="px-4 py-3.5 text-stone-600 dark:text-stone-400">
                        {c.email}
                      </td>

                      {/* Branch */}
                      <td data-label="Branch" className="px-4 py-3.5 text-stone-700 dark:text-stone-300">
                        {c.branchName}
                      </td>

                      {/* Total Bills */}
                      <td data-label="Total bills" className="px-4 py-3.5 text-center font-semibold text-stone-800 dark:text-stone-200 whitespace-nowrap">
                        {c.totalBills}
                      </td>

                      {/* Total Spent */}
                      <td data-label="Total spent" className="px-4 py-3.5 text-right font-semibold text-stone-900 dark:text-white whitespace-nowrap">
                        {formatINR(c.totalSpent)}
                      </td>

                      {/* Last Visit */}
                      <td data-label="Last visit" className="px-4 py-3.5 text-center text-stone-600 dark:text-stone-400 whitespace-nowrap">
                        {c.lastVisit}
                      </td>

                      {/* Status Badge */}
                      <td data-label="Status" className="px-4 py-3.5 text-center whitespace-nowrap">
                        {c.isActive ? (
                          <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                            Inactive
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td data-label="Actions" className="px-4 py-3.5 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onViewCustomerBills?.(c)}
                            title="View Bills"
                            aria-label={`View bills for ${c.name}`}
                            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800 dark:hover:text-stone-200"
                          >
                            <Receipt className="h-4 w-4" />
                          </button>
                          <RowActionsMenu name={c.name} actions={[{ label: 'View customer', onClick: () => onViewCustomer(c) }, ...(onViewCustomerBills ? [{ label: 'View bills', onClick: () => onViewCustomerBills(c) }] : [])]} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table Footer */}
          <div className="app-records-pagination flex flex-wrap gap-3 px-4 py-3 sm:items-center sm:justify-between border-t border-stone-200/80 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-400">
            <div>
              Showing{' '}
              <span className="font-semibold text-stone-900 dark:text-white">
                {startRecord}
              </span>{' '}
              to{' '}
              <span className="font-semibold text-stone-900 dark:text-white">
                {endRecord}
              </span>{' '}
              of{' '}
              <span className="font-semibold text-stone-900 dark:text-white">
                {total.toLocaleString('en-IN')}
              </span>{' '}
              customers
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Page size dropdown */}
              <div className="flex items-center gap-1.5">
                <SelectInput
                  aria-label="Customers per page"
                  className="app-select-sm h-8 w-auto min-w-0 text-xs font-medium"
                  value={limit}
                  onChange={(e) => onLimitChange(Number(e.target.value))}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </SelectInput>
              </div>

              {/* Page navigation */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  aria-label="Previous customer page"
                  onClick={() => onPageChange(currentPage - 1)}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-50 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>

                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const p = i + 1;
                  const isCurrent = p === currentPage;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onPageChange(p)}
                      className={`flex h-7 w-7 items-center justify-center rounded-md text-xs font-semibold transition-colors ${
                        isCurrent
                          ? 'bg-amber-500 text-white'
                          : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}

                {totalPages > 5 && (
                  <>
                    <span className="px-1 text-stone-400">...</span>
                    <button
                      type="button"
                      onClick={() => onPageChange(totalPages)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300"
                    >
                      {totalPages}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  aria-label="Next customer page"
                  onClick={() => onPageChange(currentPage + 1)}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-stone-200 bg-white text-stone-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-50 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

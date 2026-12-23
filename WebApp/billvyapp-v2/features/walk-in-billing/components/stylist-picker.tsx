'use client';

import { useId } from 'react';
import { SelectInput } from '@/components/data/form-fields';
import { useScopedQuery } from '@/hooks/use-scoped-query';
import { api } from '@/services/api-client';

export type BillingStylist = { id: string; firstName: string; lastName: string; salonId: string };
export const stylistFullName = (staff: BillingStylist) => `${staff.firstName} ${staff.lastName}`.trim();

export function StylistPicker({ salonId, disabled, value, onChange }: {
  salonId: string;
  disabled: boolean;
  value: BillingStylist | null;
  onChange: (value: BillingStylist | null) => void;
}) {
  const hintId = useId();
  const staff = useScopedQuery(
    ['billing-staff', salonId],
    () =>
      api.get<Array<Omit<BillingStylist, 'salonId'>>>('/users/staff-options', {
        params: { salonId },
      }),
    {
      enabled: !disabled && Boolean(salonId),
      placeholderData: undefined,
      staleTime: 0,
    },
  );
  const options = staff.data ?? [];

  return (
    <div className="space-y-1.5">
      <label htmlFor="stylist-name" className="text-xs font-medium text-text-secondary">
        Stylist Name *
      </label>
      <SelectInput
        id="stylist-name"
        className="h-10 w-full text-sm font-medium"
        required
        disabled={disabled || staff.isLoading}
        aria-required="true"
        aria-describedby={hintId}
        value={value?.id ?? ''}
        onChange={(event) => {
          const selected = options.find((person) => person.id === event.target.value);
          onChange(selected ? { ...selected, salonId } : null);
        }}
      >
        <option value="">
          {staff.isLoading ? 'Loading staff…' : 'Select a stylist'}
        </option>
        {options.map((person) => (
          <option key={person.id} value={person.id}>
            {person.firstName} {person.lastName}
          </option>
        ))}
      </SelectInput>
      {staff.isError ? (
        <p id={hintId} role="alert" className="text-xs text-danger">
          Could not load staff.{' '}
          <button
            type="button"
            onClick={() => void staff.refetch()}
            className="underline"
          >
            Retry
          </button>
        </p>
      ) : (
        <p id={hintId} className="text-xs text-text-secondary">
          {value
            ? 'Staff member selected.'
            : !disabled && !staff.isLoading && options.length === 0
              ? 'No active staff in this branch.'
              : 'Required: select a staff member from this branch.'}
        </p>
      )}
    </div>
  );
}

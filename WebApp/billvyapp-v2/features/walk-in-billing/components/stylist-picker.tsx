'use client';

import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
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
  const listId = useId();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const debounced = useDebouncedValue(search.trim(), 300);
  const staff = useScopedQuery(['billing-staff', salonId, debounced],
    () => api.get<Array<Omit<BillingStylist, 'salonId'>>>('/users/staff-options', {
      params: { salonId, search: debounced },
    }), { enabled: !disabled && Boolean(salonId) && debounced.length >= 2 && !value,
      placeholderData: undefined, staleTime: 0 });
  const results = debounced === search.trim() && !staff.isFetching ? staff.data ?? [] : [];
  const expanded = !disabled && open && !value && search.trim().length >= 2;
  const choose = (person: Omit<BillingStylist, 'salonId'>) => {
    onChange({ ...person, salonId });
    setOpen(false);
    setActiveIndex(-1);
  };

  return <div className="relative space-y-1.5" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <label htmlFor="stylist-name" className="text-xs font-medium text-text-secondary">Stylist Name *</label>
    <Input id="stylist-name" role="combobox" required autoComplete="off" disabled={disabled}
      aria-required="true" aria-expanded={expanded} aria-controls={listId} aria-autocomplete="list"
      aria-activedescendant={expanded && results[activeIndex] ? `${listId}-${activeIndex}` : undefined}
      aria-describedby={`${listId}-hint`}
      value={value ? stylistFullName(value) : search} placeholder="Type at least 2 characters"
      onFocus={() => setOpen(true)}
      onChange={event => { setSearch(event.target.value); onChange(null); setOpen(true); setActiveIndex(-1); }}
      onKeyDown={event => {
        if (event.key === 'Escape') { setOpen(false); setActiveIndex(-1); }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault(); setOpen(true);
          setActiveIndex(index => results.length ? (index + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length : -1);
        }
        if (event.key === 'Enter' && expanded) {
          event.preventDefault();
          if (results[activeIndex]) choose(results[activeIndex]);
        }
      }} />
    <p id={`${listId}-hint`} className="text-xs text-text-secondary">{value ? 'Staff member selected.' : 'Required: select a staff member from this branch.'}</p>
    {expanded && <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-lg border border-border bg-background p-1 shadow-lg">
      <ul id={listId} role="listbox" aria-label="Matching staff" className="max-h-56 overflow-y-auto">
        {results.map((person, index) => <li key={person.id} id={`${listId}-${index}`} role="option"
          aria-selected={index === activeIndex} className={`cursor-pointer rounded-md px-3 py-2 text-sm hover:bg-muted ${index === activeIndex ? 'bg-muted' : ''}`}
          onMouseDown={event => event.preventDefault()} onClick={() => choose(person)}>
          {person.firstName} {person.lastName}
        </li>)}
      </ul>
      {staff.isError ? <div role="alert" className="px-3 py-2 text-sm text-danger">Could not load staff. <button type="button" onClick={() => void staff.refetch()} className="underline">Retry</button></div>
        : results.length === 0 && <p role="status" className="px-3 py-2 text-sm text-text-secondary">{staff.isFetching || debounced !== search.trim() ? 'Searching staff…' : 'No matching active staff in this branch.'}</p>}
    </div>}
  </div>;
}

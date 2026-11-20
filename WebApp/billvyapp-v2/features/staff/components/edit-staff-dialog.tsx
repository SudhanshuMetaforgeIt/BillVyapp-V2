'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { SelectInput } from '@/components/data/form-fields';
import { useFormValidation } from '@/hooks/use-form-validation';
import { FormValidationErrors } from '@/components/data/form-validation-errors';
import { useUpdateStaff } from '../hooks/use-staff';
import type { AdminStaffResult, StaffItem } from '../types/staff.types';

export function EditStaffDialog({ staff, branches, roles, onClose }: {
  staff: StaffItem;
  branches: AdminStaffResult['branches'];
  roles: AdminStaffResult['roles'];
  onClose: () => void;
}) {
  const titleId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const update = useUpdateStaff();
  const [firstName, setFirstName] = useState(staff.firstName);
  const [lastName, setLastName] = useState(staff.lastName);
  const [email, setEmail] = useState(staff.email);
  const [phone, setPhone] = useState(staff.rawPhone ?? '');
  const [salonId, setSalonId] = useState(staff.salonId ?? '');
  const [roleId, setRoleId] = useState(staff.roleId ?? roles.find(role => role.code === staff.roleCode)?.id ?? '');
  const [joinedAt, setJoinedAt] = useState((staff.joinedAt ?? staff.createdAt).slice(0, 10));
  const [salary, setSalary] = useState(String(staff.salary));
  const payload = { firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim(), phone: phone.trim(), salonId, roleId, joinedAt, salary };
  const validation = useFormValidation('UpdateUserDto', payload);
  const allowedRoles = roles.filter(role => ['STAFF', 'MANAGER'].includes(role.code));

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    formRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    return () => previous?.focus();
  }, []);

  return createPortal(<div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs">
    <form ref={formRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
      className="app-dialog max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-border bg-background p-6 shadow-xl"
      onKeyDown={event => {
        if (event.key === 'Escape' && !update.isPending) { event.stopPropagation(); onClose(); }
        if (event.key === 'Tab') {
          const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input:not(:disabled), button:not(:disabled), [role="combobox"]:not([aria-disabled="true"]), select:not(:disabled)'));
          const first = controls[0]; const last = controls[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }
      }}
      onSubmit={async event => {
        event.preventDefault();
        if (update.isPending || !validation.validate()) return;
        if (!allowedRoles.some(role => role.id === roleId) || !branches.some(branch => branch.id === salonId)) return;
        try {
          await update.mutateAsync({ id: staff.id, ...payload, salary: Number(salary) });
          toast.success('Staff details updated');
          onClose();
        } catch { /* The API error stays visible so the form can be corrected. */ }
      }}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-lg font-semibold">Edit staff details</h2>
        <button type="button" aria-label="Close edit staff" onClick={onClose} disabled={update.isPending} className="rounded-md p-2 hover:bg-muted"><X className="size-4" /></button>
      </div>
      <p className="text-sm text-text-secondary">Update {staff.name}’s details.</p>
      <fieldset disabled={update.isPending} className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">First name<Input required maxLength={100} value={firstName} onChange={event => setFirstName(event.target.value)} /></label>
        <label className="space-y-1 text-sm">Last name<Input required maxLength={100} value={lastName} onChange={event => setLastName(event.target.value)} /></label>
        <label className="space-y-1 text-sm sm:col-span-2">Email<Input type="email" required maxLength={191} value={email} onChange={event => setEmail(event.target.value)} /></label>
        <label className="space-y-1 text-sm sm:col-span-2">Phone number<Input type="tel" required value={phone} onChange={event => setPhone(event.target.value)} /></label>
        <label className="space-y-1 text-sm">Branch<SelectInput aria-label="Branch" required value={salonId} onChange={event => setSalonId(event.target.value)}>
          <option value="">Select branch</option>{branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
        </SelectInput></label>
        <label className="space-y-1 text-sm">Role<SelectInput aria-label="Role" required value={roleId} onChange={event => setRoleId(event.target.value)}>
          <option value="">Select role</option>{allowedRoles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
        </SelectInput></label>
        <label className="space-y-1 text-sm">Joined date<Input type="date" required value={joinedAt} onChange={event => setJoinedAt(event.target.value)} /></label>
        <label className="space-y-1 text-sm">Monthly salary<Input type="number" required min={0} step="0.01" value={salary} onChange={event => setSalary(event.target.value)} /></label>
      </fieldset>
      <FormValidationErrors messages={validation.messages} />
      {update.isError && <p role="alert" className="text-sm text-danger">{update.error.message}</p>}
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" disabled={update.isPending} onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={update.isPending || !allowedRoles.some(role => role.id === roleId) || !branches.some(branch => branch.id === salonId)}>{update.isPending ? 'Saving…' : 'Save changes'}</Button>
      </div>
    </form>
  </div>, document.body);
}

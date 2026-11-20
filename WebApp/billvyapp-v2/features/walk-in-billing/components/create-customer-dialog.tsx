'use client';
import { customerPhoneInputSchema, customerPhoneSchema } from '../lib/customer-phone';
import { customerNameSchema } from '../lib/customer-name';

import { SelectInput } from '@/components/data/form-fields';

import { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCreateCustomer } from '../hooks/use-create-customer';
import { normalizeIndianPhone } from '../lib/bill-preview';
import type {
  WalkInCustomer,
  WalkInCustomerGender,
} from '../types/walk-in-billing.types';

type CreateCustomerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialPhone?: string;
  onCreated: (customer: WalkInCustomer) => void;
};

export function CreateCustomerDialog({
  open,
  onOpenChange,
  initialPhone = '',
  onCreated,
}: CreateCustomerDialogProps) {
  const titleId = useId();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState(normalizeIndianPhone(initialPhone));
  const [phoneError, setPhoneError] = useState('');
  const [gender, setGender] = useState<'' | WalkInCustomerGender>('');

  const create = useCreateCustomer((customer) => {
    onCreated(customer);
    onOpenChange(false);
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhone('');
    setGender('');
  });

  useEffect(() => {
    if (open) {
      setPhone(normalizeIndianPhone(initialPhone));
      setPhoneError('');
    }
  }, [open, initialPhone]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !create.isPending) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange, create.isPending]);

  if (!open) return null;

  const normalizedPhone = normalizeIndianPhone(phone);
  const firstNameResult = customerNameSchema.safeParse(firstName);
  const lastNameResult = customerNameSchema.safeParse(lastName);
  const firstNameError = firstName && !firstNameResult.success ? firstNameResult.error.issues[0].message : '';
  const lastNameError = lastName && !lastNameResult.success ? lastNameResult.error.issues[0].message : '';
  const canSubmit =
    !phoneError &&
    Boolean(gender) && firstNameResult.success &&
    lastNameResult.success &&
    email.trim().length > 0 &&
    customerPhoneSchema.safeParse(normalizedPhone).success;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !create.isPending) {
          onOpenChange(false);
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="app-surface-card w-full max-w-md p-5 shadow-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-text">
              New customer
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              Create a customer to attach to this walk-in bill.
            </p>
          </div>
          <button
            type="button"
            className="rounded-md p-1.5 text-text-secondary hover:bg-muted hover:text-text"
            onClick={() => onOpenChange(false)}
            disabled={create.isPending}
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>

        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit || create.isPending || !gender) return;
            create.mutate({
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              email: email.trim(),
              phone: normalizedPhone,
              gender,
            });
          }}
        >
          <div className="grid gap-3 panel-md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="walkin-first-name">First name</Label>
              <Input
                id="walkin-first-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                aria-invalid={Boolean(firstNameError)}
                aria-describedby={firstNameError ? `${titleId}-first-name-error` : undefined}
                autoComplete="given-name"
              />
              {firstNameError && <p id={`${titleId}-first-name-error`} role="alert" className="text-sm text-danger">{firstNameError}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="walkin-last-name">Last name</Label>
              <Input
                id="walkin-last-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                aria-invalid={Boolean(lastNameError)}
                aria-describedby={lastNameError ? `${titleId}-last-name-error` : undefined}
                autoComplete="family-name"
              />
              {lastNameError && <p id={`${titleId}-last-name-error`} role="alert" className="text-sm text-danger">{lastNameError}</p>}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="walkin-email">Email</Label>
            <Input
              id="walkin-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="walkin-phone">Phone</Label>
            <Input
              id="walkin-phone"
              inputMode="numeric"
              value={phone}
              onChange={(e) => {
                const next = customerPhoneInputSchema.safeParse(e.target.value);
                if (!next.success) { setPhoneError(next.error.issues[0].message); return; }
                setPhoneError('');
                setPhone(next.data);
              }}
              aria-invalid={Boolean(phoneError)}
              aria-describedby={phoneError ? `${titleId}-phone-error` : undefined}
              placeholder="10 local digits"
              autoComplete="tel"
            />
            {phoneError && <p id={`${titleId}-phone-error`} role="alert" className="text-sm text-danger">{phoneError}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="walkin-gender">Gender *</Label>
            <SelectInput
              className="h-10 w-full text-sm font-medium"
              id="walkin-gender" required
              value={gender}
              onChange={(e) =>
                setGender(e.target.value as '' | WalkInCustomerGender)
              }
            >
              <option value="">Select gender</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
              <option value="UNISEX">Unisex</option>
            </SelectInput>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={create.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit || create.isPending}>
              {create.isPending ? 'Creating…' : 'Create customer'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

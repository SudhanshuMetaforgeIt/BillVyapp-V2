'use client';

import { getCurrencySymbol } from '@/lib/business-region';

import { SelectInput } from '@/components/data/form-fields';
import { useFormValidation } from '@/hooks/use-form-validation';
import { FormValidationErrors } from '@/components/data/form-validation-errors';

import { useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCreateStaff } from '../hooks/use-staff';

type CreateStaffDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  branches: { id: string; name: string }[];
  roles: { id: string; name: string; code: string }[];
};

export function CreateStaffDialog({
  isOpen,
  onClose,
  branches,
  roles,
}: CreateStaffDialogProps) {
  const createStaffMutation = useCreateStaff();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('Staff@1234');
  const [salary, setSalary] = useState('');
  const [salonId, setSalonId] = useState(branches[0]?.id || '');
  const [roleId, setRoleId] = useState(
    roles.find((r) => r.code === 'STAFF')?.id || roles[0]?.id || '',
  );

  const validation=useFormValidation('CreateUserDto',{firstName,lastName:lastName.trim() || 'Staff',email,phone,password,roleId,salonId,salary});
  const clearValidation=validation.clear;
  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!validation.validate()) return;
    if (!firstName.trim() || !email.trim() || !phone.trim()) {
      setError('First name, email, and phone number are required.');
      return;
    }

    if (!roleId) {
      setError('Please select a staff role.');
      return;
    }

    if (!salonId) {
      setError('Please assign a branch. Manager and Staff require a salon.');
      return;
    }

    const salaryAmount = Number(salary);
    if (!salary.trim() || !Number.isFinite(salaryAmount) || salaryAmount < 0) {
      setError('Please enter a valid monthly salary.');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      await createStaffMutation.mutateAsync({
        firstName: firstName.trim(),
        lastName: lastName.trim() || 'Staff',
        email: email.trim(),
        phone: phone.trim(),
        password,
        roleId,
        salonId: salonId || undefined,
        salary: salaryAmount,
      });

      clearValidation();
      onClose();
      // Reset form
      setFirstName('');
      setLastName('');
      setEmail('');
      setPhone('');
      setPassword('Staff@1234');
      setSalary('');
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Failed to add staff member. Email or phone may already exist.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs">
      <div className="app-porcelain-surface app-dialog relative w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-xl dark:border-stone-800 dark:bg-stone-900 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-100 pb-4 dark:border-stone-800">
          <div>
            <h2 className="text-lg font-bold text-stone-900 dark:text-white">
              Add New Staff Member
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Assign roles and permissions for branch employees.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-600 dark:hover:bg-stone-800 dark:hover:text-stone-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="mt-4 space-y-4">
          <FormValidationErrors messages={validation.messages} />
          {/* First & Last Name */}
          <div className="grid grid-cols-1 gap-3 panel-md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                First Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                aria-invalid={Boolean(validation.fieldError('firstName'))} value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="e.g. Amit"
                className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-800 focus:border-amber-500 focus:outline-hidden dark:border-stone-800 dark:bg-stone-800 dark:text-stone-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                Last Name
              </label>
              <input
                type="text"
                aria-invalid={Boolean(validation.fieldError('lastName'))} value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="e.g. Kumar"
                className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-800 focus:border-amber-500 focus:outline-hidden dark:border-stone-800 dark:bg-stone-800 dark:text-stone-200"
              />
            </div>
          </div>

          {/* Email & Phone */}
          <div className="grid grid-cols-1 gap-3 panel-md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                Email Address <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                required
                aria-invalid={Boolean(validation.fieldError('email'))} value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. amit.kumar@billvy.dev"
                className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-800 focus:border-amber-500 focus:outline-hidden dark:border-stone-800 dark:bg-stone-800 dark:text-stone-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                Phone Number <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                aria-invalid={Boolean(validation.fieldError('phone'))} value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-800 focus:border-amber-500 focus:outline-hidden dark:border-stone-800 dark:bg-stone-800 dark:text-stone-200"
              />
            </div>
          </div>

          {/* Role & Branch */}
          <div className="grid grid-cols-1 gap-3 panel-md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                Staff Role <span className="text-rose-500">*</span>
              </label>
              <SelectInput
                className="mt-1 h-10 w-full text-sm font-medium"
                aria-invalid={Boolean(validation.fieldError('roleId'))} value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                required
              >
                {roles
                  .filter((r) => r.code === 'MANAGER' || r.code === 'STAFF')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.code})
                    </option>
                  ))}
              </SelectInput>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                Assigned Branch Location{' '}
                <span className="text-rose-500">*</span>
              </label>
              <SelectInput
                className="mt-1 h-10 w-full text-sm font-medium"
                aria-invalid={Boolean(validation.fieldError('salonId'))} value={salonId}
                onChange={(e) => setSalonId(e.target.value)}
                required
              >
                <option value="">Select branch</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </SelectInput>
            </div>
          </div>

          {/* Salary & Password */}
          <div className="grid grid-cols-1 gap-3 panel-md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                Monthly Salary ({getCurrencySymbol()}){' '}
                <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min={0}
                step="1"
                aria-invalid={Boolean(validation.fieldError('salary'))} value={salary}
                onChange={(e) => setSalary(e.target.value)}
                placeholder="e.g. 28000"
                className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-800 focus:border-amber-500 focus:outline-hidden dark:border-stone-800 dark:bg-stone-800 dark:text-stone-200"
              />
              <p className="mt-1 text-[11px] text-stone-400">
                Enter the staff member&apos;s monthly salary manually.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                Temporary Password
              </label>
              <input
                type="text"
                aria-invalid={Boolean(validation.fieldError('password'))} value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs text-stone-800 focus:border-amber-500 focus:outline-hidden dark:border-stone-800 dark:bg-stone-800 dark:text-stone-200"
              />
              <p className="mt-1 text-[11px] text-stone-400">
                Default password for initial login. Staff can change it
                afterwards.
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100 dark:border-stone-800">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="h-9 px-4 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="h-9 px-5 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white shadow-xs"
            >
              {loading && (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              )}
              Save Staff
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

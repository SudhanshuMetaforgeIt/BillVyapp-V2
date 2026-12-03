"use client";
import { useState } from 'react';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '@/services/api-client';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useScopedQuery } from '@/hooks/use-scoped-query';
import { Button } from '@/components/ui/button';
import { describeApiError } from '@/lib/api-errors';
import { invalidateAfter } from '@/lib/query-invalidation';
import { Modal } from '@/components/data/modal';

const CropDialog = dynamic(() => import('./invoice-logo-crop-dialog').then(m => m.InvoiceLogoCropDialog));
type Logos = { businessLogo: string | null; salonLogo: string | null; effectiveLogo: string | null };
type Target = 'business' | 'salon';
export function InvoiceLogoPanel({ salonId }: { salonId: string }) {
  const user = useCurrentUser(); const client = useQueryClient();
  const [editing, setEditing] = useState<{ target: Target; file: File } | null>(null);
  const [removing, setRemoving] = useState<Target | null>(null);
  const path = `/salons/${salonId}/invoice-logo`;
  const query = useScopedQuery(['salons', salonId, 'invoice-logo'], () => api.get<Logos>(path), { placeholderData: undefined });
  const refresh = () => invalidateAfter(client, 'salons');
  const remove = useMutation({ mutationFn: (target: Target) => api.delete(`${path}/${target}`), onSuccess: async () => { await refresh(); setRemoving(null); toast.success('Logo removed'); }, onError: e => toast.error(describeApiError(e).message) });
  function choose(file: File | undefined, target: Target) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) { toast.error('Choose a PNG, JPEG or WebP image up to 5 MB.'); return; }
    setEditing({ target, file });
  }
  return <section className="app-surface-card space-y-4 p-5" aria-label="Invoice logos">
    <div><h2 className="text-lg font-semibold">Invoice logos</h2><p className="text-sm text-text-secondary">The salon logo overrides the business default. Existing issued invoices keep their original branding.</p></div>
    {query.isLoading ? <p role="status">Loading logos…</p> : query.isError ? <div role="alert"><p>{describeApiError(query.error).message}</p><Button onClick={() => void query.refetch()}>Retry</Button></div> : <div className="grid gap-4 sm:grid-cols-2">
      {(['business', 'salon'] as const).map(target => { const logo = target === 'business' ? query.data?.businessLogo : query.data?.salonLogo; const editable = target === 'salon' || user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN'; return <div key={target} className="space-y-3 rounded-xl border border-border p-4">
        <h3 className="font-medium">{target === 'business' ? 'Business default logo' : 'Salon logo override'}</h3>
        <div className="flex h-28 items-center justify-center rounded-lg bg-white p-2 text-sm text-slate-600">{logo ? <Image src={logo} alt={`${target} invoice logo`} width={320} height={160} unoptimized className="max-h-full max-w-full object-contain" /> : <span>{target === 'salon' && query.data?.businessLogo ? 'Using business default' : 'No logo uploaded'}</span>}</div>
        {editable ? <div className="flex flex-wrap gap-2"><label className="inline-flex cursor-pointer items-center rounded-md border border-border px-3 py-2 text-sm">{logo ? 'Replace logo' : 'Upload logo'}<input aria-label={`Upload ${target} logo`} type="file" accept="image/png,image/jpeg,image/webp" disabled={remove.isPending} className="sr-only" onChange={e => { choose(e.target.files?.[0], target); e.target.value = ''; }} /></label>{logo ? <Button type="button" variant="ghost" disabled={remove.isPending} onClick={() => setRemoving(target)}>Remove</Button> : null}</div> : <p className="text-xs text-text-secondary">Your business admin manages this logo.</p>}
      </div>; })}
    </div>}
    <p className="text-xs text-text-secondary">PNG, JPEG or WebP up to 5 MB. Wide and square logos are supported. With no logo, invoices show the business and salon names.</p>
    {editing ? <CropDialog key={editing.target + editing.file.lastModified} file={editing.file} onClose={() => setEditing(null)} onSave={async file => { await api.post(`${path}/${editing.target}`, file, { headers: { 'Content-Type': file.type }, timeout: 90000 }); await refresh(); setEditing(null); toast.success('Invoice logo saved'); }} /> : null}
    {removing ? <Modal open title="Remove invoice logo?" description={removing === 'business' ? 'Salons without an override will use their business name.' : 'This salon will return to the business default logo.'} busy={remove.isPending} onClose={() => setRemoving(null)}><p className="mb-4 text-sm">Existing issued invoices keep their original logo.</p><div className="flex justify-end gap-2"><Button variant="outline" disabled={remove.isPending} onClick={() => setRemoving(null)}>Cancel</Button><Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate(removing)}>{remove.isPending ? 'Removing…' : 'Remove logo'}</Button></div></Modal> : null}
  </section>;
}

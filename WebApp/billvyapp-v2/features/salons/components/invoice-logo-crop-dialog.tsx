"use client";
import { useEffect, useRef, useState, useId } from 'react';
import { Modal } from '@/components/data/modal';
import { Button } from '@/components/ui/button';
import { DEFAULT_LOGO, drawLogo, exportLogo, type LogoAdjustment } from '../lib/invoice-logo-crop';
import { describeApiError } from '@/lib/api-errors';

export function InvoiceLogoCropDialog({ file, onClose, onSave }: { file: File; onClose: () => void; onSave: (file: File) => Promise<void> }) {
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [crop, setCrop] = useState<LogoAdjustment>(DEFAULT_LOGO);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; crop: LogoAdjustment } | null>(null);
  const id = useId();
  useEffect(() => {
    let cancelled = false; let decoded: ImageBitmap | undefined;
    void createImageBitmap(file).then(bitmap => { decoded = bitmap; if (cancelled) bitmap.close(); else if (bitmap.width > 8192 || bitmap.height > 8192 || bitmap.width * bitmap.height > 20000000) { bitmap.close(); setError('Choose an image within 8192 pixels per side and 20 megapixels.'); } else setImage(bitmap); }).catch(() => { if (!cancelled) setError('This image could not be opened.'); });
    return () => { cancelled = true; decoded?.close(); };
  }, [file]);
  useEffect(() => { if (canvas.current && image) drawLogo(canvas.current, image, crop); }, [crop, image]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const root = controls.current?.closest('[role="dialog"]');
    const items = () => Array.from(root?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') ?? []);
    items()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const list = items(), first = list[0], last = list[list.length - 1];
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || !root?.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !root?.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', trap);
    return () => { document.removeEventListener('keydown', trap); previous?.focus(); };
  }, []);
  async function save() {
    if (!image || busy) return; setBusy(true); setError(null);
    try { await onSave(await exportLogo(image, crop)); } catch (e) { setError(describeApiError(e).message); } finally { setBusy(false); }
  }
  return <Modal open title="Frame your invoice logo" description="Fit the whole logo or crop it to the invoice header." busy={busy} onClose={onClose} className="max-w-lg">
    <div ref={controls} className="space-y-4">
      <div className="rounded-xl border border-border bg-white p-4 text-center text-slate-900">
        <canvas ref={canvas} width={1600} height={800} aria-label="Invoice logo preview. Drag to reposition or use the sliders." className="aspect-[2/1] w-full touch-none cursor-grab" onPointerDown={e => { if (!image || busy) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, crop }; }} onPointerMove={e => { const start = drag.current; if (!start || busy) return; const bounds = e.currentTarget.getBoundingClientRect(); const clamp = (v: number) => Math.max(-1, Math.min(1, v)); setCrop({ ...start.crop, x: clamp(start.crop.x + (e.clientX - start.x) * 2 / bounds.width), y: clamp(start.crop.y + (e.clientY - start.y) * 2 / bounds.height) }); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }} />
        <p className="mt-2 border-t border-amber-500 pt-2 text-lg font-semibold tracking-widest">INVOICE</p>
      </div>
      <p className="text-xs text-text-secondary">White shows the invoice background. Existing transparency is preserved. Output: 1600 × 800 PNG.</p>
      <fieldset disabled={busy || !image} className="space-y-3">
        <legend className="sr-only">Logo adjustments</legend>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={crop.fit ? 'default' : 'outline'} onClick={() => setCrop(DEFAULT_LOGO)}>Fit whole logo</Button>
          <Button type="button" variant={!crop.fit ? 'default' : 'outline'} onClick={() => setCrop({ ...DEFAULT_LOGO, fit: false })}>Crop to frame</Button>
          <Button type="button" variant="ghost" onClick={() => setCrop(c => ({ ...c, rotation: (c.rotation + 90) % 360, x: 0, y: 0 }))}>Rotate 90°</Button>
        </div>
        {([{ key: 'zoom', label: 'Zoom', min: 1, max: 3 }, { key: 'x', label: 'Horizontal position', min: -1, max: 1 }, { key: 'y', label: 'Vertical position', min: -1, max: 1 }] as const).map(c => <label key={c.key} htmlFor={`${id}-${c.key}`} className="block text-sm">{c.label}<input id={`${id}-${c.key}`} type="range" min={c.min} max={c.max} step={0.01} value={crop[c.key]} onChange={e => setCrop(v => ({ ...v, [c.key]: Number(e.target.value) }))} className="block w-full accent-champagne" /></label>)}
      </fieldset>
      {!image && !error ? <p role="status">Opening logo…</p> : null}
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="button" disabled={!image || busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save logo'}</Button></div>
    </div>
  </Modal>;
}

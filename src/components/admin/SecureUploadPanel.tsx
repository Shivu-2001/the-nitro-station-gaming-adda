import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Shield, Trash2, UploadCloud } from 'lucide-react';
import { HoldToConfirmButton } from '../ui/hold-to-confirm-button';

interface SecureUploadItem {
  id: string;
  format: 'jpg' | 'png';
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  uploadedAt: string;
  uploadedBy: string;
}

const MAX_BYTES = 5 * 1024 * 1024;

export const SecureUploadPanel: React.FC = () => {
  const [items, setItems] = useState<SecureUploadItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadList = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/admin/secure-uploads', { credentials: 'include' });
      const json = await res.json();
      if (res.ok && json.success && Array.isArray(json.data)) {
        setItems(json.data);
      }
    } catch {
      // Keep UI quiet on initial load failure
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatus(null);
    if (file.size > MAX_BYTES) {
      setStatus({ type: 'err', text: 'File exceeds the 5 MB limit and was rejected before upload.' });
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setIsUploading(true);
    try {
      const res = await fetch('/api/admin/secure-uploads', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Upload rejected.');
      }
      setStatus({ type: 'ok', text: json.message || 'File saved securely outside the web root.' });
      await loadList();
    } catch (err: any) {
      setStatus({ type: 'err', text: err?.message || 'Upload rejected.' });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    setStatus(null);
    try {
      const res = await fetch(`/api/admin/secure-uploads/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Could not delete file.');
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
      setStatus({ type: 'ok', text: 'File deleted permanently.' });
    } catch (err: any) {
      setStatus({ type: 'err', text: err?.message || 'Could not delete file.' });
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Shield className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              5. Secure private file vault (JPG &amp; PNG only)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Checks binary file signature (not filename), rejects files over 5 MB before saving, stores under a random filename outside the web root, and serves without script execution.
            </p>
          </div>
        </div>

        <label className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800">
          <UploadCloud className="h-4 w-4" aria-hidden="true" />
          <span>{isUploading ? 'Validating…' : 'Upload JPG / PNG'}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,.jpg,.jpeg,.png"
            onChange={handleFileChange}
            disabled={isUploading}
            className="sr-only"
          />
        </label>
      </div>

      {status && (
        <div
          role={status.type === 'err' ? 'alert' : 'status'}
          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
            status.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {status.type === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      {isLoading ? (
        <p className="text-xs text-slate-500">Loading private files…</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-slate-500">No private vault files uploaded yet.</p>
      ) : (
        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {items.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="truncate font-mono font-medium text-[#0F172A]">
                  {item.id}.{item.format}
                </p>
                <p className="text-slate-500">
                  {item.width} × {item.height} px · {Math.round(item.sizeBytes / 1024)} KB · {item.format.toUpperCase()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/admin/secure-uploads/${encodeURIComponent(item.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Open
                </a>
                <HoldToConfirmButton
                  size="sm"
                  variant="danger"
                  durationMs={1150}
                  label="Hold to delete"
                  holdingLabel="Keep holding…"
                  earlyReleaseLabel="Hold longer"
                  icon={<Trash2 className="h-3 w-3" aria-hidden="true" />}
                  onConfirm={() => handleDelete(item.id)}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

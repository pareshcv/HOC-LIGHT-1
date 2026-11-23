import React, { useEffect, useState } from 'react';

export type AccountingBankDetails = {
  accountHolder: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  bankAddress: string;
  branch: string;
  qrCodeUrl: string;
};

const emptyDetails: AccountingBankDetails = {
  accountHolder: '',
  bankName: '',
  accountNumber: '',
  ifsc: '',
  bankAddress: '',
  branch: '',
  qrCodeUrl: '',
};

export const AccountingBankDetailsSettings: React.FC = () => {
  const [details, setDetails] = useState<AccountingBankDetails>(emptyDetails);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/accounting/bank-details')
      .then(async response => {
        if (!response.ok) throw new Error('Could not load bank details.');
        return response.json();
      })
      .then(data => { if (active) setDetails({ ...emptyDetails, ...(data.bankDetails || {}) }); })
      .catch(error => { if (active) setMessage(error.message || 'Could not load bank details.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const update = (key: keyof AccountingBankDetails, value: string) =>
    setDetails(current => ({ ...current, [key]: value }));

  const uploadQr = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMessage('Choose a QR code image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage('QR image must be 5 MB or smaller.');
      return;
    }

    setUploadingQr(true);
    setMessage('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the QR image.'));
        reader.onerror = () => reject(new Error('Could not read the QR image.'));
        reader.readAsDataURL(file);
      });
      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl, name: file.name }),
      });
      const data = await response.json();
      if (!response.ok || !data.url) throw new Error(data.error || 'QR upload failed.');
      update('qrCodeUrl', data.url);
      setMessage('QR code uploaded. Save the bank details to use it in PIs.');
    } catch (error: any) {
      setMessage(error?.message || 'QR upload failed.');
    } finally {
      setUploadingQr(false);
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch('/api/accounting/bank-details', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bankDetails: details }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save bank details.');
      setDetails({ ...emptyDetails, ...(data.bankDetails || details) });
      setMessage('Bank details saved for 100% bank-payment PIs.');
    } catch (error: any) {
      setMessage(error?.message || 'Could not save bank details.');
    } finally {
      setSaving(false);
    }
  };

  const fields: Array<[keyof AccountingBankDetails, string, boolean]> = [
    ['accountHolder', 'Account holder name', true],
    ['bankName', 'Bank name', true],
    ['accountNumber', 'Account number', true],
    ['ifsc', 'IFSC code', true],
    ['branch', 'Branch', true],
    ['bankAddress', 'Bank address', true],
  ];

  return <details className="mb-3 rounded-2xl border border-slate-200 bg-white shadow-xs" data-theme-surface-level="2">
    <summary className="cursor-pointer list-none px-4 py-3 font-bold text-sm">
      Bank Details &amp; QR Settings <span className="ml-1 text-xs font-medium text-slate-500">(used only for 100% bank-payment PIs)</span>
    </summary>
    <form onSubmit={save} className="border-t border-slate-200 p-4 space-y-3">
      {loading ? <p className="text-xs text-slate-500">Loading saved bank details…</p> : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {fields.map(([key, label, required]) => (
              <label key={key} className="flex flex-col gap-1 text-xs font-semibold">
                {label}
                <input value={details[key]} onChange={event => update(key, event.target.value)} required={required}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900" />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold cursor-pointer">
              {uploadingQr ? 'Uploading QR…' : details.qrCodeUrl ? 'Replace QR code' : 'Upload QR code'}
              <input type="file" accept="image/*" className="sr-only" disabled={uploadingQr}
                onChange={event => { void uploadQr(event.target.files?.[0]); event.currentTarget.value = ''; }} />
            </label>
            {details.qrCodeUrl && <img src={details.qrCodeUrl} alt="Saved bank payment QR code" className="h-16 w-16 object-contain border rounded bg-white" />}
            <button type="submit" disabled={saving || loading} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
              {saving ? 'Saving…' : 'Save Bank Details'}
            </button>
          </div>
          {message && <p role="status" className="text-xs text-slate-600">{message}</p>}
        </>
      )}
    </form>
  </details>;
};

import React from 'react';
import { X } from 'lucide-react';
import { AuthenticatedMediaImage } from '../common/AuthenticatedMediaImage';
import { useDocumentViewer } from '../../context/DocumentViewerContext';
import { StagePhotoPicker } from './StagePhotoPicker';

interface Props {
  local: boolean;
  onLocalChange: (value: boolean) => void;
  parcels: string[];
  onParcelChange: React.Dispatch<React.SetStateAction<string[]>>;
  bilty: string;
  onBiltyChange: (url: string) => void;
  transporter: string;
  onTransporterChange: (value: string) => void;
  lr: string;
  onLrChange: (value: string) => void;
  orderNumber: string;
  customerName?: string;
  busy: boolean;
  onBusy: (value: boolean) => void;
}

export function DispatchPhotoFields(props: Props) {
  const { openDocumentViewer } = useDocumentViewer();
  function preview(url: string, index: number, parcel: boolean) {
    const label = parcel ? 'Parcel Box Photo' : 'LR Receipt Photo';
    return <div key={url + index} className="relative">
      <AuthenticatedMediaImage url={url} alt={label} className="aspect-[3/4] w-full rounded-lg object-contain"
        onClick={() => openDocumentViewer({ url, images: parcel ? props.parcels : [url], initialIndex: index,
          title: label, orderNumber: props.orderNumber, customerName: props.customerName, documentType: parcel ? 'PARCEL' : 'BILTY' })} />
      <button type="button" aria-label={'Remove ' + label} className="absolute right-1 top-1 rounded bg-red-700 p-1 text-white"
        onClick={() => parcel ? props.onParcelChange(list => list.filter((_, i) => i !== index)) : props.onBiltyChange('')}>
        <X size={14} />
      </button>
    </div>;
  }
  return <>
    <label className="flex items-center gap-2 text-xs font-semibold">
      <input type="checkbox" checked={props.local} onChange={e => props.onLocalChange(e.target.checked)} />
      No Bilty Required — Local Delivery
    </label>
    <div className="grid grid-cols-2 gap-2">
      <section className="min-w-0 space-y-2">
        <h4 className="text-xs font-bold">1. Parcel Box Photo</h4>
        <StagePhotoPicker kind="Parcel" multiple disabled={props.busy} onBusy={props.onBusy}
          onPhoto={url => props.onParcelChange(list => [...list, url])} />
        {props.parcels.map((url, i) => preview(url, i, true))}
      </section>
      <section className="min-w-0 space-y-2">
        <h4 className="text-xs font-bold">2. LR Receipt Photo</h4>
        {props.bilty && preview(props.bilty, 0, false)}
        <StagePhotoPicker kind="Bilty" disabled={props.busy} onBusy={props.onBusy} onPhoto={props.onBiltyChange} />
      </section>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <label className="min-w-0 text-xs font-semibold">Transporter Name
        <input type="text" autoComplete="off" className="mt-1 w-full rounded-lg border p-2" value={props.transporter} onChange={e => props.onTransporterChange(e.target.value)} />
      </label>
      <label className="min-w-0 text-xs font-semibold">LR Number
        <input type="text" autoComplete="off" className="mt-1 w-full rounded-lg border p-2" value={props.lr} onChange={e => props.onLrChange(e.target.value)} />
      </label>
    </div>
  </>;
}

import React, { useState } from 'react';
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
  orderNumber: string;
  customerName?: string;
  busy: boolean;
  onBusy: (value: boolean) => void;
}

export function DispatchPhotoFields(props: Props) {
  const [previewHost, setPreviewHost] = useState<HTMLDivElement | null>(null);
  const { openDocumentViewer } = useDocumentViewer();
  function preview(url: string, index: number, parcel: boolean) {
    const label = parcel ? 'Parcel Box Photo' : 'LR Receipt Photo';
    return <div key={label + url + index} className="relative min-w-0">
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
    <label data-stage-local-delivery className="rounded-xl border p-3 flex items-center gap-2 text-xs font-semibold">
      <input type="checkbox" checked={props.local} onChange={e => {
        props.onLocalChange(e.target.checked);
        if (e.target.checked) props.onBiltyChange('');
      }} />
      No Bilty Required — Local Delivery
    </label>
    <div className="grid grid-cols-2 gap-2">
      <section className="min-w-0 space-y-2">
        <h4 className="text-xs font-bold">1. Parcel Box Photo</h4>
        <StagePhotoPicker kind="Parcel" previewHost={previewHost} multiple disabled={props.busy} onBusy={props.onBusy}
          onPhoto={url => props.onParcelChange(list => [...list, url])} />
      </section>
      <fieldset disabled={props.local} className="min-w-0 space-y-2 disabled:opacity-50">
        <h4 className="text-xs font-bold">2. LR Receipt Photo</h4>
        <StagePhotoPicker key={String(props.local)} kind="Bilty" previewHost={previewHost}
          disabled={props.local || props.busy} onBusy={props.onBusy} onPhoto={props.onBiltyChange} />
      </fieldset>
    </div>
    <div ref={setPreviewHost} className="empty:hidden" />
    {(props.parcels.length > 0 || props.bilty) && (
      <div aria-label="Dispatch photos" className="grid w-full min-w-0 grid-flow-col gap-1.5 overflow-x-auto pb-1"
        style={{ gridAutoColumns: 'calc((100% - 1.5rem) / 5)' }}>
        {props.parcels.map((url, i) => preview(url, i, true))}
        {props.bilty && preview(props.bilty, 0, false)}
      </div>
    )}
  </>;
}

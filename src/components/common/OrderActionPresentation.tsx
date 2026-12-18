import React from 'react';
import { ArrowRightLeft, Camera, Check, CircleX, ClipboardList, Clock, Eye, FileText, Layers, Package, Pencil, Search, Send, Truck, Upload, Wrench, Boxes, ShieldCheck } from 'lucide-react';

export function orderActionKind(label: string) {
  const text = label.toLowerCase();
  if (/cancel|reject|decline|close/.test(text)) return 'danger';
  if (/timeline|history|revision chain|revisions/.test(text)) return 'history';
  if (/dispatch|delivery/.test(text)) return 'dispatch';
  if (/packing photo|photo|camera/.test(text)) return 'photo';
  if (/upload|create revision/.test(text)) return 'upload';
  if (/awaiting|waiting/.test(text)) return 'waiting';
  if (/update material request|review \/ update material request/.test(text)) return 'edit';
  if (/issue material|issue\b|material request/.test(text)) return 'material';
  if (/transfer|department/.test(text)) return 'transfer';
  if (/modify|edit/.test(text)) return 'edit';
  if (/inspect|review|check/.test(text)) return 'inspect';
  if (/voucher|order details|^details$|generate pi/.test(text)) return 'document';
  if (/parcel|package/.test(text)) return 'parcel';
  if (/accept|approve|complete/.test(text)) return 'accept';
  if (/route|send/.test(text)) return 'route';
  if (/view|details/.test(text)) return 'view';
  return 'action';
}

export function OrderActionIcon({ kind, size = 16 }: { kind: string; size?: number }) {
  const Icon = ({ danger: CircleX, history: Clock, upload: Upload, dispatch: Truck, waiting: Clock,
    material: Boxes, qc: ShieldCheck, photo: Camera, transfer: ArrowRightLeft, edit: Pencil, inspect: Search,
    parcel: Package, document: FileText, accept: Check, route: Send, view: Eye, action: Wrench } as Record<string, typeof Eye>)[kind] || FileText;
  return <Icon size={size} aria-hidden="true" data-waiting-clock={kind === 'waiting' || undefined} />;
}

export function actionText(node: React.ReactNode): string {
  return React.Children.toArray(node).map(child => typeof child === 'string' || typeof child === 'number' ? String(child)
    : React.isValidElement<{ children?: React.ReactNode }>(child) && (typeof child.type === 'string' || child.type === React.Fragment)
      ? actionText(child.props.children) : '').join(' ').trim();
}

export function OrderActionSymbol({ kind }: { kind: string }) {
  return <span data-order-action-symbol="all"><OrderActionIcon kind={kind} /></span>;
}

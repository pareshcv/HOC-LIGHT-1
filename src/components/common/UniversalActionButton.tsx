import React from 'react';
import { Pencil, Phone, X } from 'lucide-react';

type Action = 'edit' | 'whatsapp' | 'call' | 'close';
export function WhatsAppIcon({ size = 22 }: { size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32" fill="currentColor">
    <path d="M23.4 8.6A10.4 10.4 0 0 0 6.9 21.1L5.5 26.5l5.5-1.4A10.4 10.4 0 0 0 23.4 8.6ZM16 24.7a8.6 8.6 0 0 1-4.4-1.2l-.3-.2-3.3.9.9-3.2-.2-.3A8.6 8.6 0 1 1 16 24.7Zm4.7-6.4c-.3-.1-1.6-.8-1.9-.9-.3-.1-.5-.1-.7.2l-.9 1.1c-.2.2-.3.2-.6.1a7 7 0 0 1-2.1-1.3 7.7 7.7 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.3-.5c.1-.2 0-.4 0-.5l-.8-1.9c-.2-.5-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4s-1 1-1 2.3 1 2.6 1.1 2.8c.2.3 2 3.8 4.2 4.8s2.5.9 3.4.8c.5-.1 1.6-.7 1.8-1.3.2-.6.2-1.1.2-1.3-.1-.2-.3-.3-.5-.4Z" />
  </svg>;
}

export function UniversalActionButton({ action, onClick, href, label, disabled = false }: {
  action: Action; onClick?: () => void; href?: string; label: string; disabled?: boolean;
}) {
  const icon = action === 'edit' ? <Pencil size={21} /> : action === 'call' ? <Phone size={22} /> :
    action === 'close' ? <X size={22} /> : <WhatsAppIcon size={25} />;
  const props = { 'data-universal-action': action, 'aria-label': label, title: label, className: 'universal-action-button' };
  const content = <>{icon}<span data-mobile-contact-caption hidden>{action === 'whatsapp' ? 'WhatsApp' : action === 'call' ? 'Call' : action === 'edit' ? 'Edit' : 'Close'}</span></>;
  return href && !disabled
    ? <a {...props} href={href} onClick={onClick}>{content}</a>
    : <button {...props} type="button" disabled={disabled} onClick={onClick}>{content}</button>;
}

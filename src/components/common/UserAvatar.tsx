import React from 'react';
import { useDocumentViewer } from '../../context/DocumentViewerContext';
import { getThumbnailMediaUrl } from '../../utils/privateMedia';

interface UserAvatarProps {
  src?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'square' | 'circle';
  className?: string;
  fallbackIcon?: React.ReactNode;
  status?: 'active' | 'inactive';
  onClick?: () => void;
  enableEnlarge?: boolean;
}

const sizeClasses = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-xl'
};

const bgColors = [
  'bg-amber-100 text-amber-900 border-amber-300',
  'bg-blue-100 text-blue-900 border-blue-300',
  'bg-emerald-100 text-emerald-900 border-emerald-300',
  'bg-purple-100 text-purple-900 border-purple-300',
  'bg-rose-100 text-rose-900 border-rose-300',
  'bg-indigo-100 text-indigo-900 border-indigo-300'
];

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name = 'User',
  size = 'md',
  shape = 'square',
  className = '',
  fallbackIcon,
  status,
  onClick,
  enableEnlarge = true
}) => {
  const [imgError, setImgError] = React.useState(false);
  const docViewer = useDocumentViewer();

  // Generate deterministic color index from name
  const colorIndex = Math.abs(
    (name || 'U').split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
  ) % bgColors.length;

  const initials = (name || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w.charAt(0).toUpperCase())
    .join('');

  const roundedClass = shape === 'circle' ? 'rounded-full' : 'rounded-xl';

  const handleClick = (e: React.MouseEvent) => {
    if (onClick) {
      e.stopPropagation();
      onClick();
    } else if (enableEnlarge && src && typeof src === 'string' && src.trim() && !imgError) {
      e.stopPropagation();
      docViewer.openDocumentViewer({
        url: src.trim(),
        title: name || 'Profile / Shop Logo',
        documentType: 'PHOTO'
      });
    }
  };

  const hasValidSrc = Boolean(src && typeof src === 'string' && src.trim().length > 0);
  const isClickable = Boolean(onClick || (enableEnlarge && hasValidSrc && !imgError));

  return (
    <div 
      onClick={isClickable ? handleClick : undefined}
      data-user-avatar-frame="true"
      data-avatar-status={status || undefined}
      className={`relative inline-flex shrink-0 ${isClickable ? 'cursor-pointer hover:opacity-90 active:scale-95 transition-transform' : ''} ${className}`}
    >
      {hasValidSrc && !imgError ? (
        <img
          src={getThumbnailMediaUrl(src.trim()) || src.trim()}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setImgError(true)}
          className={`${sizeClasses[size]} ${roundedClass} object-cover border border-slate-200/80 shadow-2xs bg-white`}
        />
      ) : (
        <div
          className={`${sizeClasses[size]} ${roundedClass} ${bgColors[colorIndex]} border flex items-center justify-center font-bold tracking-tight shadow-2xs`}
        >
          {fallbackIcon || initials || 'U'}
        </div>
      )}

      {status && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
            status === 'active' ? 'bg-emerald-600' : 'bg-red-600'
          }`}
          data-theme-foreground="fixed"
          title={`Status: ${status}`}
        />
      )}
    </div>
  );
};

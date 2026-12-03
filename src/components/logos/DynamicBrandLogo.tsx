import React, { useEffect, useState } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { HocLightLogo } from './HocLightLogo';
import { LactoLogo } from './LactoLogo';

interface DynamicLogoProps {
  type: 'hoc' | 'lacto';
  className?: string;
  showSubtitle?: boolean;
  variant?: 'full' | 'compact' | 'monochrome';
  /** Optional draft scale override for the Website Settings live preview. */
  zoom?: number;
  /** Anchor the configured zoom to an outer edge in paired brand layouts. */
  zoomOrigin?: 'center' | 'left' | 'right';
}

const normalizeLogoScale = (value: unknown): number => {
  const parsed = value == null ? 1 : Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(2, Math.max(0.5, parsed));
};

export const DynamicBrandLogo: React.FC<DynamicLogoProps> = ({
  type,
  className = 'h-10 w-auto',
  showSubtitle = true,
  variant = 'full',
  zoom,
  zoomOrigin = 'center'
}) => {
  const { settings } = useCatalogue();
  const [hocImgError, setHocImgError] = useState(false);
  const [lactoImgError, setLactoImgError] = useState(false);

  useEffect(() => {
    setHocImgError(false);
  }, [settings.hocLogoUrl]);

  useEffect(() => {
    setLactoImgError(false);
  }, [settings.lactoLogoUrl]);

  const configuredScale = type === 'hoc' ? settings.hocLogoScale : settings.lactoLogoScale;
  const logoScale = normalizeLogoScale(zoom ?? configuredScale);
  const renderScaled = (logo: React.ReactNode) => (
    <span
      className="inline-flex items-center justify-center"
      style={{ transform: `scale(${logoScale})`, transformOrigin: `${zoomOrigin} center` }}
    >
      {logo}
    </span>
  );

  if (type === 'hoc') {
    if (settings.hocLogoUrl && settings.hocLogoUrl.trim() && !hocImgError) {
      return renderScaled(
        <img
          src={settings.hocLogoUrl}
          alt={settings.hocBrandName || 'HOC light'}
          className={`hoc-transparent-media ${className} object-contain`}
          onError={() => setHocImgError(true)}
        />
      );
    }
    return renderScaled(<HocLightLogo className={className} variant={variant} />);
  }

  if (type === 'lacto') {
    if (settings.lactoLogoUrl && settings.lactoLogoUrl.trim() && !lactoImgError) {
      return renderScaled(
        <img
          src={settings.lactoLogoUrl}
          alt={settings.lactoBrandName || 'Lacto Enterprise'}
          className={`hoc-transparent-media ${className} object-contain`}
          onError={() => setLactoImgError(true)}
        />
      );
    }
    return renderScaled(<LactoLogo className={className} showSubtitle={showSubtitle} />);
  }

  return null;
};

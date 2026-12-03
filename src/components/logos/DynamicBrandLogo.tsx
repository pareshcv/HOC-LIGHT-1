import React, { useEffect, useState } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { HocLightLogo } from './HocLightLogo';
import { LactoLogo } from './LactoLogo';

interface DynamicLogoProps {
  type: 'hoc' | 'lacto';
  className?: string;
  showSubtitle?: boolean;
  variant?: 'full' | 'compact' | 'monochrome';
}

export const DynamicBrandLogo: React.FC<DynamicLogoProps> = ({
  type,
  className = 'h-10 w-auto',
  showSubtitle = true,
  variant = 'full'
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

  if (type === 'hoc') {
    if (settings.hocLogoUrl && settings.hocLogoUrl.trim() && !hocImgError) {
      return (
        <img
          src={settings.hocLogoUrl}
          alt={settings.hocBrandName || 'HOC light'}
          className={`hoc-transparent-media ${className} object-contain`}
          onError={() => setHocImgError(true)}
        />
      );
    }
    return <HocLightLogo className={className} variant={variant} />;
  }

  if (type === 'lacto') {
    if (settings.lactoLogoUrl && settings.lactoLogoUrl.trim() && !lactoImgError) {
      return (
        <img
          src={settings.lactoLogoUrl}
          alt={settings.lactoBrandName || 'Lacto Enterprise'}
          className={`hoc-transparent-media ${className} object-contain`}
          onError={() => setLactoImgError(true)}
        />
      );
    }
    return <LactoLogo className={className} showSubtitle={showSubtitle} />;
  }

  return null;
};

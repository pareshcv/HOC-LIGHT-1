import React from 'react';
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

  if (type === 'hoc') {
    if (settings.hocLogoUrl && settings.hocLogoUrl.trim()) {
      return (
        <img
          src={settings.hocLogoUrl}
          alt={settings.hocBrandName || 'HOC light'}
          className={`${className} object-contain`}
          onError={(e) => {
            // If uploaded image fails, gracefully fallback to vector
            e.currentTarget.style.display = 'none';
          }}
        />
      );
    }
    return <HocLightLogo className={className} variant={variant} />;
  }

  if (type === 'lacto') {
    if (settings.lactoLogoUrl && settings.lactoLogoUrl.trim()) {
      return (
        <img
          src={settings.lactoLogoUrl}
          alt={settings.lactoBrandName || 'Lacto Enterprise'}
          className={`${className} object-contain`}
          onError={(e) => {
            // If uploaded image fails, gracefully fallback to vector
            e.currentTarget.style.display = 'none';
          }}
        />
      );
    }
    return <LactoLogo className={className} showSubtitle={showSubtitle} />;
  }

  return null;
};

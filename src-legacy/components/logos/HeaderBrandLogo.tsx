import React from 'react';
import { DynamicBrandLogo } from './DynamicBrandLogo';

interface HeaderBrandLogoProps {
  className?: string;
  showHoc?: boolean;
  showLacto?: boolean;
}

/** Shared white logo card for the public site and CMS headers. */
export const HeaderBrandLogo: React.FC<HeaderBrandLogoProps> = ({
  className = '',
  showHoc = true,
  showLacto = true,
}) => {
  const showDivider = showHoc && showLacto;

  return (
    <div
      data-brand-logo-panel
      style={{ backgroundColor: "#fff", backgroundImage: "none", color: "#0f172a", opacity: 1 }}
      className={`brand-header-logo-panel flex shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ${className}`}
    >
      {showHoc && (
        <DynamicBrandLogo
          type="hoc"
          variant="compact"
          className="h-5 w-auto max-w-[112px] object-contain"
        />
      )}
      {showDivider && <span aria-hidden="true" className="brand-header-logo-divider shrink-0" />}
      {showLacto && (
        <DynamicBrandLogo
          type="lacto"
          variant="compact"
          showSubtitle={false}
          className="h-5 w-auto max-w-[112px] object-contain"
        />
      )}
    </div>
  );
};

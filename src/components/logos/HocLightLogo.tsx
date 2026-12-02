import React from 'react';

interface LogoProps {
  className?: string;
  variant?: 'full' | 'compact' | 'monochrome';
}

export const HocLightLogo: React.FC<LogoProps> = ({ className = 'h-10 w-auto', variant = 'full' }) => {
  const idPrefix = React.useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 460 260"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="HOC light - Finished Lighting Solution"
    >
      <defs>
        {/* H gradient */}
        <linearGradient id={`${idPrefix}-hoc_h_grad`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#42BDCF" />
          <stop offset="35%" stopColor="#138872" />
          <stop offset="100%" stopColor="#12483F" />
        </linearGradient>

        {/* O gradient */}
        <linearGradient id={`${idPrefix}-hoc_o_grad`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDA4B9" />
          <stop offset="25%" stopColor="#FDA4B9" />
          <stop offset="80%" stopColor="#D93662" />
          <stop offset="100%" stopColor="#982446" />
        </linearGradient>

        {/* C outer gradient */}
        <linearGradient id={`${idPrefix}-hoc_c_grad`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0B303C" />
          <stop offset="50%" stopColor="#116E5E" />
          <stop offset="100%" stopColor="#20A890" />
        </linearGradient>

        {/* Red Fins gradient */}
        <linearGradient id={`${idPrefix}-hoc_red_grad`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#BE123C" />
          <stop offset="50%" stopColor="#F05278" />
          <stop offset="100%" stopColor="#7C1D3B" />
        </linearGradient>

        {/* Light text glow filter */}
        <filter id={`${idPrefix}-hoc_text_shadow`} x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="2" stdDeviation="1.5" floodColor="#000000" floodOpacity="0.4" />
        </filter>
      </defs>

      {/* ---------------- LETTER H ---------------- */}
      <g>
        <path
          d="M 22 25 L 75 25 L 75 92 L 115 92 L 115 25 L 168 25 L 168 185 L 115 185 L 115 132 L 75 132 L 75 185 L 22 185 Z"
          fill="url(#${idPrefix}-hoc_h_grad)"
          stroke="#082D29"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      </g>

      {/* ---------------- LETTER O (Vibrant Pink Donut with Orange & Cyan overlaps) ---------------- */}
      <g>
        {/* Outer Magenta Donut Circle */}
        <path
          d="M 215 25 C 160 25 118 68 118 118 C 118 168 160 210 215 210 C 270 210 312 168 312 118 C 312 68 270 25 215 25 Z M 215 72 C 242 72 263 93 263 118 C 263 143 242 164 215 164 C 188 164 167 143 167 118 C 167 93 188 72 215 72 Z"
          fill="url(#${idPrefix}-hoc_o_grad)"
          opacity="0.96"
        />
        {/* Orange crescent overlap behind H on left */}
        <path
          d="M 215 25 C 160 25 118 68 118 118 C 118 168 160 210 215 210 C 192 210 178 195 168 178 L 168 164 C 167 148 167 132 167 118 C 167 93 182 72 215 72 Z"
          fill="#138872"
          opacity="0.95"
        />
        {/* Light Cyan crescent overlap behind C on right */}
        <path
          d="M 248 38 C 285 58 312 86 312 118 C 312 150 285 178 248 198 C 260 178 263 150 263 118 C 263 86 260 58 248 38 Z"
          fill="#A3E8ED"
          opacity="0.9"
        />
      </g>

      {/* ---------------- LETTER C (Deep Blue Ring with Yellow Core) ---------------- */}
      <g>
        {/* Base C Arc */}
        <path
          d="M 378 40 C 345 25 315 25 285 38 C 248 56 226 95 230 135 C 235 178 272 210 315 212 C 352 214 382 195 402 172 L 366 142 C 354 158 338 168 318 166 C 294 164 274 145 272 122 C 270 98 284 78 308 72 C 326 67 344 72 355 82 Z"
          fill="url(#${idPrefix}-hoc_c_grad)"
          stroke="#12483F"
          strokeWidth="3"
        />

        {/* Concentric Yellow/Cyan Glowing Arc inside C */}
        <path
          d="M 364 56 C 338 45 310 47 292 60 C 270 76 257 104 260 130 C 263 156 283 182 310 185 C 330 187 352 176 368 160"
          fill="none"
          stroke="#FDA4B9"
          strokeWidth="6"
          strokeLinecap="round"
          opacity="0.95"
        />
        <path
          d="M 364 56 C 338 45 310 47 292 60 C 270 76 257 104 260 130 C 263 156 283 182 310 185 C 330 187 352 176 368 160"
          fill="none"
          stroke="#42BDCF"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.8"
        />
      </g>

      {/* ---------------- RED HEAT SINK / COOLING FINS ON C ---------------- */}
      <g>
        {/* Main horizontal block */}
        <rect x="372" y="94" width="60" height="48" fill="url(#${idPrefix}-hoc_red_grad)" rx="2" />
        {/* Vertical fin slots */}
        <rect x="390" y="88" width="5.5" height="60" fill="#FFFFFF" />
        <rect x="408" y="88" width="5.5" height="60" fill="#FFFFFF" />
        {/* Right fin tips */}
        <rect x="424" y="98" width="16" height="8" fill="#982446" rx="1" />
        <rect x="424" y="114" width="16" height="8" fill="#982446" rx="1" />
        <rect x="424" y="130" width="16" height="8" fill="#982446" rx="1" />
      </g>

      {/* ---------------- REGISTERED TRADEMARK (R) ---------------- */}
      <g transform="translate(412, 18)">
        <circle cx="15" cy="15" r="13" stroke="#000000" strokeWidth="2.5" fill="none" />
        <text
          x="15"
          y="20.5"
          textAnchor="middle"
          fontSize="15"
          fontWeight="bold"
          fontFamily="Arial, sans-serif"
          fill="#000000"
        >
          R
        </text>
      </g>

      {/* ---------------- OVERLAY TEXT "light" ---------------- */}
      <g filter="url(#${idPrefix}-hoc_text_shadow)" transform="translate(195, 120)">
        {/* Background thick white stroke outline for high readability */}
        <text
          x="60"
          y="90"
          fontSize="96"
          fontStyle="italic"
          fontWeight="900"
          fontFamily="'Georgia', 'Times New Roman', serif"
          fill="#000000"
          stroke="#FFFFFF"
          strokeWidth="10"
          strokeLinejoin="round"
          textAnchor="middle"
          letterSpacing="-1px"
        >
          light
        </text>
        {/* Foreground glossy black text */}
        <text
          x="60"
          y="90"
          fontSize="96"
          fontStyle="italic"
          fontWeight="900"
          fontFamily="'Georgia', 'Times New Roman', serif"
          fill="#111111"
          textAnchor="middle"
          letterSpacing="-1px"
        >
          light
        </text>
      </g>
    </svg>
  );
};

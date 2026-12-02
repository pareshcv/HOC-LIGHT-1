import React from 'react';

interface LactoLogoProps {
  className?: string;
  showSubtitle?: boolean;
}

export const LactoLogo: React.FC<LactoLogoProps> = ({ className = 'h-12 w-auto', showSubtitle = true }) => {
  const idPrefix = React.useId().replace(/:/g, '');
  return (
    <svg
      viewBox={showSubtitle ? "0 0 540 280" : "22 45 486 170"}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="LACTO Lighting Solution - Complete SKD and Housing Solution"
    >
      <defs>
        {/* L Gradient */}
        <linearGradient id={`${idPrefix}-lacto_l_grad`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#42BDCF" />
          <stop offset="50%" stopColor="#138872" />
          <stop offset="100%" stopColor="#116E5E" />
        </linearGradient>

        {/* A Gradient */}
        <linearGradient id={`${idPrefix}-lacto_a_grad`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#A3E8ED" />
          <stop offset="60%" stopColor="#20A890" />
          <stop offset="100%" stopColor="#116E5E" />
        </linearGradient>

        {/* C Gradient (Orange to Magenta) */}
        <linearGradient id={`${idPrefix}-lacto_c_grad`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FB7897" />
          <stop offset="50%" stopColor="#FDA4B9" />
          <stop offset="100%" stopColor="#B82952" />
        </linearGradient>

        {/* T Gradient (Cyan tube with yellow core) */}
        <linearGradient id={`${idPrefix}-lacto_t_grad`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#176D81" />
          <stop offset="50%" stopColor="#42BDCF" />
          <stop offset="100%" stopColor="#195667" />
        </linearGradient>

        {/* O Ring Gradient */}
        <linearGradient id={`${idPrefix}-lacto_o_grad`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#164E63" />
          <stop offset="60%" stopColor="#0B303C" />
          <stop offset="100%" stopColor="#082D29" />
        </linearGradient>

        {/* Bulb Golden Gradient */}
        <linearGradient id={`${idPrefix}-lacto_bulb_grad`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FECDD8" />
          <stop offset="50%" stopColor="#42BDCF" />
          <stop offset="100%" stopColor="#138872" />
        </linearGradient>

        {/* Bulb Base Screw Gradient */}
        <linearGradient id={`${idPrefix}-lacto_base_grad`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#42BDCF" />
          <stop offset="100%" stopColor="#116E5E" />
        </linearGradient>
      </defs>

      {/* ================= LETTER L ================= */}
      <g>
        <path
          d="M 28 85 C 28 80 32 76 38 76 L 54 76 C 60 76 64 80 64 85 L 64 165 L 86 165 C 92 165 96 169 96 175 L 96 189 C 96 195 92 199 86 199 L 38 199 C 32 199 28 195 28 189 Z"
          fill="url(#${idPrefix}-lacto_l_grad)"
          stroke="#116E5E"
          strokeWidth="2.5"
        />
        {/* Soft 3D Highlight */}
        <path
          d="M 33 82 L 40 82 L 40 185 L 33 185 Z"
          fill="#FFFFFF"
          opacity="0.25"
        />
      </g>

      {/* ================= LETTER A ================= */}
      <g>
        <path
          d="M 126 76 C 134 76 141 81 144 89 L 176 186 C 178 192 174 199 166 199 L 152 199 C 147 199 142 195 140 190 L 133 167 L 110 167 L 103 190 C 101 195 96 199 91 199 L 77 199 C 69 199 65 192 68 186 L 100 89 C 103 81 110 76 118 76 Z M 121 116 L 114 144 L 129 144 Z"
          fill="url(#${idPrefix}-lacto_a_grad)"
          stroke="#116E5E"
          strokeWidth="2.5"
        />
      </g>

      {/* ================= LETTER C ================= */}
      <g>
        <path
          d="M 242 108 C 238 98 228 85 210 85 C 185 85 166 106 166 137 C 166 168 185 190 210 190 C 230 190 240 176 244 166 C 246 160 252 157 258 159 L 268 162 C 274 164 277 171 274 177 C 266 195 244 213 210 213 C 168 213 138 180 138 137 C 138 94 168 62 210 62 C 242 62 265 78 273 98 C 276 104 273 111 266 113 L 255 116 C 250 117 244 114 242 108 Z"
          fill="url(#${idPrefix}-lacto_c_grad)"
          stroke="#990033"
          strokeWidth="2.5"
        />
      </g>

      {/* ================= LETTER T ================= */}
      <g>
        {/* Top Horizontal Bar */}
        <rect
          x="250"
          y="76"
          width="78"
          height="24"
          rx="12"
          fill="url(#${idPrefix}-lacto_t_grad)"
          stroke="#176D81"
          strokeWidth="2.5"
        />
        {/* Vertical Stem */}
        <rect
          x="278"
          y="92"
          width="22"
          height="106"
          rx="10"
          fill="url(#${idPrefix}-lacto_t_grad)"
          stroke="#176D81"
          strokeWidth="2.5"
        />
        {/* Inner Glowing Tube Line */}
        <line x1="258" y1="88" x2="320" y2="88" stroke="#BFDBFE" strokeWidth="4" strokeLinecap="round" />
        <line x1="289" y1="94" x2="289" y2="190" stroke="#BFDBFE" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* ================= LETTER O & WRAPPING BULB ================= */}
      <g>
        {/* Base Navy O Ring */}
        <circle cx="380" cy="138" r="48" fill="url(#${idPrefix}-lacto_o_grad)" stroke="#001144" strokeWidth="3" />
        <circle cx="380" cy="138" r="32" fill="#FFFFFF" />

        {/* Concentric Yellow/Cyan Glowing Core */}
        <circle cx="380" cy="138" r="40" fill="none" stroke="#FDA4B9" strokeWidth="4" />
        <circle cx="380" cy="138" r="38" fill="none" stroke="#42BDCF" strokeWidth="1.5" />

        {/* Right Crescent Arc of Glowing Bulb */}
        <path
          d="M 370 70 C 420 70 460 100 460 142 C 460 162 448 180 435 195 L 420 185 C 430 172 440 158 440 142 C 440 112 408 88 370 88 Z"
          fill="url(#${idPrefix}-lacto_bulb_grad)"
        />

        {/* Screw Base of the Bulb */}
        <path d="M 358 200 Q 395 208 430 196 L 428 206 Q 395 218 360 208 Z" fill="url(#${idPrefix}-lacto_base_grad)" />
        <path d="M 364 212 Q 395 224 424 212 L 420 222 Q 395 232 368 220 Z" fill="url(#${idPrefix}-lacto_base_grad)" />
        <path d="M 372 226 Q 395 236 416 226 L 410 236 Q 395 244 378 234 Z" fill="#116E5E" />

        {/* Glowing Rays / Sparks */}
        {/* Ray 1 (Top) */}
        <path d="M 405 24 Q 407 35 407 46 Q 401 35 405 24 Z" fill="#20A890" stroke="#42BDCF" strokeWidth="1.5" />
        <ellipse cx="406" cy="40" rx="5" ry="14" fill="#42BDCF" transform="rotate(10 406 40)" />

        {/* Ray 2 (Top Right) */}
        <ellipse cx="468" cy="74" rx="4.5" ry="14" fill="#42BDCF" transform="rotate(45 468 74)" />

        {/* Ray 3 (Right) */}
        <ellipse cx="498" cy="136" rx="4.5" ry="14" fill="#42BDCF" transform="rotate(80 498 136)" />

        {/* Ray 4 (Bottom Right) */}
        <ellipse cx="474" cy="188" rx="4.5" ry="13" fill="#42BDCF" transform="rotate(120 474 188)" />
      </g>

      {/* ================= TYPOGRAPHY ================= */}
      {showSubtitle && (
        <g>
          {/* "Lighting Solution" */}
          <text
            x="24"
            y="244"
            fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
            fontSize="38"
            fontWeight="800"
            fill="#111827"
            letterSpacing="-0.5px"
          >
            Lighting Solution
          </text>

          {/* "Complete SKD and Housing Solution" */}
          <text
            x="25"
            y="272"
            fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
            fontSize="18"
            fontWeight="600"
            fill="#374151"
            letterSpacing="0.2px"
          >
            Complete SKD and Housing Solution
          </text>
        </g>
      )}
    </svg>
  );
};

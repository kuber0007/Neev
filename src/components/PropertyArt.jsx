import React from 'react'

// Sunlit, welcoming residential color palettes for illustrated Indian apartments
const DAYLIGHT_PALETTES = {
  terracotta: {
    skyTop: '#DDEEFF',
    skyBot: '#FFF1DE',
    facade: '#FFF9F2',
    side: '#E9D5C3',
    roof: '#C25E3A',
    trim: '#9A4427',
    win: '#5A7694',
    winLight: '#FFE3A8',
    lawn: '#96B97A',
    tree: '#4D7C46',
    treeLight: '#73A664',
  },
  cobalt: {
    skyTop: '#CFE5FF',
    skyBot: '#F2F7FF',
    facade: '#FFFFFF',
    side: '#D6E2F5',
    roof: '#2A4E9B',
    trim: '#1D3A78',
    win: '#4C73AD',
    winLight: '#FFF0B8',
    lawn: '#8BB98A',
    tree: '#3E7B59',
    treeLight: '#68AA81',
  },
  obsidian: {
    skyTop: '#DCE9FA',
    skyBot: '#FFEED6',
    facade: '#FBFBF9',
    side: '#E2E4E8',
    roof: '#263242',
    trim: '#17202B',
    win: '#4A6178',
    winLight: '#FFE6AD',
    lawn: '#8CB87D',
    tree: '#417347',
    treeLight: '#689C6A',
  },
  sand: {
    skyTop: '#E5F0FA',
    skyBot: '#FFF4DC',
    facade: '#FFFDF7',
    side: '#EAE0CC',
    roof: '#B5834B',
    trim: '#8A6032',
    win: '#5E7285',
    winLight: '#FFE8B5',
    lawn: '#9FC27C',
    tree: '#528044',
    treeLight: '#7CAB66',
  },
  slate: {
    skyTop: '#D4E4F7',
    skyBot: '#F4F2EE',
    facade: '#F6F7F9',
    side: '#D4DAE3',
    roof: '#334155',
    trim: '#1E293B',
    win: '#506B8A',
    winLight: '#FDE68A',
    lawn: '#86B58B',
    tree: '#366E54',
    treeLight: '#5C9B7C',
  },
  graphite: {
    skyTop: '#DCE7F5',
    skyBot: '#FDEEE2',
    facade: '#FFFFFF',
    side: '#E5E3DE',
    roof: '#4B5563',
    trim: '#374151',
    win: '#5A738C',
    winLight: '#FFE5AC',
    lawn: '#93BC82',
    tree: '#487A4E',
    treeLight: '#6FA370',
  },
  emerald: {
    skyTop: '#D5EEF0',
    skyBot: '#EFFAF3',
    facade: '#FBFDFB',
    side: '#D4E6DF',
    roof: '#146B5C',
    trim: '#0D4F44',
    win: '#3C7572',
    winLight: '#FFF0B3',
    lawn: '#7FC08C',
    tree: '#2E7250',
    treeLight: '#5BA379',
  },
  clay: {
    skyTop: '#FDE8DF',
    skyBot: '#FFF8ED',
    facade: '#FFFBF6',
    side: '#EBD4C8',
    roof: '#B4553F',
    trim: '#873C2A',
    win: '#647387',
    winLight: '#FFE5AD',
    lawn: '#A1C17F',
    tree: '#527E46',
    treeLight: '#7BA66A',
  },
}

export function PropertyArt({ property, slide = 0, accent = '#1D4ED8', className = '' }) {
  const palette = DAYLIGHT_PALETTES[property.styleVariant] || DAYLIGHT_PALETTES.cobalt
  const seed = property.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)

  if (slide === 1) {
    // Crisp Daylight Architectural Floor Plan
    return (
      <div className={`relative h-full w-full overflow-hidden bg-[#F4F7FB] ${className}`}>
        <svg viewBox="0 0 400 260" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id={`fp-${property.id}`} width="18" height="18" patternUnits="userSpaceOnUse">
              <path d="M 18 0 L 0 0 0 18" fill="none" stroke="rgba(29,78,216,0.065)" strokeWidth="0.8" />
            </pattern>
          </defs>
          <rect width="400" height="260" fill={`url(#fp-${property.id})`} />
          <g transform="translate(52, 30)">
            {/* Floor drop shadow */}
            <rect x="6" y="6" width="296" height="190" rx="6" fill="rgba(20,24,31,0.06)" />
            {/* Rooms */}
            <rect
              x="0"
              y="0"
              width="296"
              height="190"
              rx="4"
              fill="#FFFFFF"
              stroke="#1E293B"
              strokeWidth="2.5"
            />
            {/* Warm wood living floor */}
            <rect x="2" y="2" width="126" height="98" fill="#FAF3E8" />
            {/* Bedroom soft sage */}
            <rect x="2" y="101" width="126" height="87" fill="#F2F7F4" />
            {/* Kitchen tile */}
            <rect x="130" y="2" width="164" height="86" fill="#F4F6FA" />
            {/* Balcony */}
            <rect
              x="0"
              y="-14"
              width="128"
              height="14"
              rx="2"
              fill={accent}
              fillOpacity="0.14"
              stroke={accent}
              strokeWidth="1.2"
              strokeDasharray="4 3"
            />
            <line x1="128" y1="0" x2="128" y2="190" stroke="#1E293B" strokeWidth="2" />
            <line x1="0" y1="100" x2="128" y2="100" stroke="#1E293B" strokeWidth="2" />
            <line x1="128" y1="88" x2="296" y2="88" stroke="#1E293B" strokeWidth="2" />
            <line x1="214" y1="88" x2="214" y2="190" stroke="#1E293B" strokeWidth="1.8" />
            {/* Minimal furniture shapes */}
            <rect x="18" y="26" width="54" height="22" rx="4" fill="#DCE3EE" />
            <rect x="20" y="118" width="58" height="44" rx="4" fill="#D4E5DB" />
            <rect x="148" y="16" width="52" height="28" rx="4" fill="#E3E9F2" />
            {/* Labels */}
            <text
              x="64"
              y="76"
              textAnchor="middle"
              fill="#1E293B"
              fontSize="9.5"
              fontWeight="700"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Living
            </text>
            <text
              x="64"
              y="177"
              textAnchor="middle"
              fill="#1E293B"
              fontSize="9.5"
              fontWeight="700"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Master Suite
            </text>
            <text
              x="212"
              y="54"
              textAnchor="middle"
              fill="#1E293B"
              fontSize="9.5"
              fontWeight="700"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Dining & Kitchen
            </text>
            <text
              x="171"
              y="146"
              textAnchor="middle"
              fill="#475569"
              fontSize="8.5"
              fontWeight="600"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Bed 02
            </text>
            <text
              x="255"
              y="146"
              textAnchor="middle"
              fill="#475569"
              fontSize="8.5"
              fontWeight="600"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Bath
            </text>
            <text
              x="148"
              y="213"
              textAnchor="middle"
              fill={accent}
              fontSize="9"
              fontWeight="700"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              {property.sqft.toLocaleString('en-IN')} sqft · {property.bhk} · {property.facing} facing
            </text>
          </g>
        </svg>
      </div>
    )
  }

  if (slide === 2) {
    // Sunlit Warm Living Room Interior
    return (
      <div className={`relative h-full w-full overflow-hidden ${className}`}>
        <svg viewBox="0 0 400 260" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={`wall-${property.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDFBF7" />
              <stop offset="100%" stopColor="#EFE9DE" />
            </linearGradient>
            <linearGradient id={`floor-${property.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#DFC7A9" />
              <stop offset="100%" stopColor="#C9AE8D" />
            </linearGradient>
          </defs>
          <rect width="400" height="186" fill={`url(#wall-${property.id})`} />
          <rect y="186" width="400" height="74" fill={`url(#floor-${property.id})`} />
          {/* Sunlit balcony window */}
          <rect x="224" y="22" width="144" height="164" rx="4" fill="#CFE6FF" />
          <rect x="224" y="110" width="144" height="76" fill="#E6F4E7" />
          <circle cx="326" cy="60" r="18" fill="#FFF7D6" opacity="0.9" />
          <line x1="296" y1="22" x2="296" y2="186" stroke="#FFFFFF" strokeWidth="5" />
          <rect x="224" y="22" width="144" height="164" rx="4" fill="none" stroke="#FFFFFF" strokeWidth="6" />
          {/* Diagonal sunlight wash */}
          <polygon points="224,186 368,186 286,260 96,260" fill="#FFFFFF" opacity="0.32" />
          {/* Soft rug */}
          <ellipse cx="122" cy="224" rx="88" ry="18" fill="#F8F5F0" opacity="0.9" />
          {/* Warm framed art */}
          <rect x="44" y="42" width="96" height="68" rx="4" fill="#FFFFFF" stroke="#E2DBD0" strokeWidth="2" />
          <rect x="52" y="50" width="80" height="52" fill="#F6EFE5" />
          <circle cx="92" cy="76" r="16" fill={accent} opacity="0.85" />
          {/* Cozy modern sofa */}
          <rect x="34" y="150" width="156" height="36" rx="10" fill="#3D4C5E" />
          <rect x="38" y="132" width="148" height="24" rx="8" fill="#4D5F75" />
          <rect x="48" y="138" width="26" height="22" rx="5" fill={accent} />
          <rect x="148" y="138" width="26" height="22" rx="5" fill="#F3E5CF" />
          {/* Coffee table */}
          <rect x="82" y="198" width="76" height="9" rx="3" fill="#8C6239" />
          <rect x="92" y="207" width="5" height="18" fill="#6E4B2B" />
          <rect x="143" y="207" width="5" height="18" fill="#6E4B2B" />
          {/* Indoor plant */}
          <rect x="194" y="160" width="18" height="26" rx="3" fill="#C97E5C" />
          <ellipse cx="195" cy="146" rx="9" ry="18" fill="#5D9361" transform="rotate(-18 195 146)" />
          <ellipse cx="211" cy="144" rx="8" ry="17" fill="#76AD74" transform="rotate(16 211 144)" />
          {/* Warm pendant */}
          <line x1="116" y1="0" x2="116" y2="26" stroke="#8C7E6A" strokeWidth="1.5" />
          <path d="M 98 34 Q 116 14 134 34 Z" fill="#F7D59C" />
        </svg>
      </div>
    )
  }

  if (slide === 3) {
    // Daylight Neighborhood Map
    return (
      <div className={`relative h-full w-full overflow-hidden bg-[#EBF1EE] ${className}`}>
        <svg viewBox="0 0 400 260" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
          {/* City blocks & parks */}
          <rect width="400" height="260" fill="#EDF1EE" />
          <rect x="24" y="26" width="90" height="62" rx="8" fill="#D5EBCD" />
          <rect x="260" y="150" width="112" height="78" rx="8" fill="#D5EBCD" />
          <rect x="148" y="24" width="84" height="58" rx="6" fill="#E3E6E2" />
          <rect x="262" y="26" width="108" height="64" rx="6" fill="#E3E6E2" />
          <rect x="24" y="170" width="110" height="62" rx="6" fill="#E3E6E2" />
          {/* Roads */}
          <path d="M -10 132 Q 115 110, 200 128 T 410 92" fill="none" stroke="#FFFFFF" strokeWidth="14" />
          <path
            d="M -10 132 Q 115 110, 200 128 T 410 92"
            fill="none"
            stroke="#FCD34D"
            strokeWidth="1.8"
            strokeDasharray="8 6"
          />
          <path d="M 142 -10 L 186 270" fill="none" stroke="#FFFFFF" strokeWidth="10" />
          {/* Radius halo */}
          <circle
            cx="195"
            cy="126"
            r="56"
            fill={accent}
            fillOpacity="0.10"
            stroke={accent}
            strokeOpacity="0.3"
            strokeDasharray="4 4"
          />
          {/* Map pin */}
          <circle cx="195" cy="126" r="14" fill="#FFFFFF" stroke={accent} strokeWidth="3" />
          <circle cx="195" cy="126" r="6" fill={accent} />
          {/* Clean pill labels */}
          <rect x="135" y="88" width="120" height="22" rx="11" fill="#14181F" />
          <text
            x="195"
            y="103"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="10"
            fontWeight="700"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            {property.locality}
          </text>
          <rect x="28" y="42" width="76" height="19" rx="9" fill="#FFFFFF" />
          <text
            x="66"
            y="55"
            textAnchor="middle"
            fill="#2F6F42"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            Park · 0.3 km
          </text>
          <rect x="272" y="44" width="84" height="19" rx="9" fill="#FFFFFF" />
          <text
            x="314"
            y="57"
            textAnchor="middle"
            fill="#334155"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            Metro · 1.2 km
          </text>
          <rect x="268" y="176" width="90" height="19" rx="9" fill="#FFFFFF" />
          <text
            x="313"
            y="189"
            textAnchor="middle"
            fill="#2F6F42"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            School · 0.8 km
          </text>
        </svg>
      </div>
    )
  }

  // Slide 0 — Sunlit Daylight Residential Building Elevation
  const cols = 3 + (seed % 2)
  const rows = 4 + (seed % 2)
  const bWidth = 136 + (seed % 3) * 14
  const bHeight = 148 + (seed % 2) * 20
  const bx = (400 - bWidth) / 2 - 14
  const by = 222 - bHeight

  return (
    <div className={`relative h-full w-full overflow-hidden ${className}`}>
      <svg viewBox="0 0 400 260" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={`sky-${property.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.skyTop} />
            <stop offset="100%" stopColor={palette.skyBot} />
          </linearGradient>
        </defs>
        <rect width="400" height="260" fill={`url(#sky-${property.id})`} />
        {/* Warm sun */}
        <circle cx={312 - (seed % 60)} cy="54" r="24" fill="#FFFDF0" opacity="0.88" />
        {/* Soft clouds */}
        <g fill="#FFFFFF" opacity="0.72">
          <ellipse cx={78 + (seed % 40)} cy="60" rx="34" ry="12" />
          <ellipse cx={96 + (seed % 40)} cy="52" rx="22" ry="10" />
          <ellipse cx="290" cy="112" rx="26" ry="9" />
        </g>
        {/* Distant soft buildings */}
        <rect x="24" y="138" width="56" height="90" rx="3" fill={palette.side} opacity="0.55" />
        <rect x="318" y="122" width="60" height="106" rx="3" fill={palette.side} opacity="0.55" />
        {/* Lush landscaped lawn */}
        <rect y="220" width="400" height="40" fill={palette.lawn} />
        <rect y="238" width="400" height="22" fill="#E6E4DF" />
        {/* Isometric building wing */}
        <polygon
          points={`${bx + bWidth},${by + 12} ${bx + bWidth + 34},${by + 28} ${bx + bWidth + 34},222 ${bx + bWidth},222`}
          fill={palette.side}
        />
        {/* Rooftop parapet & terrace */}
        <rect x={bx + 6} y={by - 12} width={bWidth - 12} height="13" rx="2" fill={palette.roof} />
        <rect x={bx - 4} y={by - 2} width={bWidth + 8} height="7" rx="1.5" fill={palette.trim} />
        {/* Main sunlit facade */}
        <rect x={bx} y={by} width={bWidth} height={bHeight} rx="2" fill={palette.facade} />
        {/* Accent balcony band */}
        <rect
          x={bx - 3}
          y={by + bHeight * 0.48}
          width={bWidth + 6}
          height="5"
          rx="1"
          fill={accent}
          opacity="0.88"
        />
        {/* Crisp reflective windows & balconies */}
        {[...Array(rows)].map((_, r) =>
          [...Array(cols)].map((__, c) => {
            const cellW = (bWidth - 28) / cols
            const cellH = (bHeight - 36) / rows
            const wx = bx + 14 + c * cellW + 4
            const wy = by + 16 + r * cellH + 3
            const warm = (seed + r * 3 + c * 7) % 5 === 0
            return (
              <g key={`${r}-${c}`}>
                <rect
                  x={wx}
                  y={wy}
                  width={cellW - 8}
                  height={cellH - 8}
                  rx="2.5"
                  fill={warm ? palette.winLight : palette.win}
                />
                <rect
                  x={wx - 2}
                  y={wy + cellH - 12}
                  width={cellW - 4}
                  height="3.5"
                  rx="1"
                  fill={palette.side}
                />
              </g>
            )
          }),
        )}
        {/* Warm lobby entrance */}
        <rect x={bx + bWidth / 2 - 18} y="196" width="36" height="26" rx="3" fill={palette.trim} />
        <rect
          x={bx + bWidth / 2 - 12}
          y="201"
          width="24"
          height="21"
          rx="1.5"
          fill="#FFE7B3"
          opacity="0.85"
        />
        {/* Landscaping trees */}
        <g>
          <rect x={bx - 32} y="198" width="5" height="26" rx="2" fill="#7D5A3E" />
          <circle cx={bx - 29.5} cy="190" r="19" fill={palette.tree} />
          <circle cx={bx - 23} cy="184" r="13" fill={palette.treeLight} />
        </g>
        <g>
          <rect x={bx + bWidth + 54} y="200" width="5" height="24" rx="2" fill="#7D5A3E" />
          <circle cx={bx + bWidth + 56.5} cy="194" r="16" fill={palette.tree} />
          <circle cx={bx + bWidth + 62} cy="188" r="11" fill={palette.treeLight} />
        </g>
      </svg>
    </div>
  )
}

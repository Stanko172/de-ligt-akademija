export function Logo({ width = 210 }: { width?: number }) {
  return (
    <svg role="img" aria-label="Logo: Ctrl + Alt + De Ligt" width={width} height={(width * 2) / 3} viewBox="0 0 280 200">
      <rect x="10" y="20" width="120" height="70" rx="14" fill="#2A2A30" />
      <rect x="10" y="20" width="120" height="62" rx="14" fill="#3A3A42" />
      <text x="70" y="61" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="26" fontWeight="700" fill="#F2F2F4">Ctrl</text>
      <rect x="146" y="20" width="120" height="70" rx="14" fill="#2A2A30" />
      <rect x="146" y="20" width="120" height="62" rx="14" fill="#3A3A42" />
      <text x="206" y="61" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="26" fontWeight="700" fill="#F2F2F4">Alt</text>
      <rect x="10" y="104" width="256" height="78" rx="14" fill="#8E1F29" />
      <rect x="10" y="104" width="256" height="70" rx="14" fill="#D02F3C" />
      <text x="138" y="150" textAnchor="middle" fontFamily="Space Grotesk, sans-serif" fontSize="30" fontWeight="700" fill="#FFFFFF" letterSpacing="1">DE LIGT</text>
    </svg>
  );
}

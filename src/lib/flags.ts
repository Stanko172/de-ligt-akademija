export const FLAG_REASONS = ['prelagano', 'pretesko', 'netocno', 'nejasno', 'drugo'] as const;
export type FlagReason = (typeof FLAG_REASONS)[number];

export const FLAG_LABELS: Record<FlagReason, string> = {
  prelagano: 'Prelagano',
  pretesko: 'Preteško',
  netocno: 'Netočno',
  nejasno: 'Nejasno pitanje',
  drugo: 'Nešto drugo',
};

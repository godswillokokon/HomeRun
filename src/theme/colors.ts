export const colors = {
  background: '#F6F7F9',
  surface: '#FFFFFF',
  textPrimary: '#0B0B0C',
  textSecondary: '#6B7280',
  textTertiary: '#9CA3AF',
  accent: '#0E7C66',
  accentMuted: '#E6F4F0',
  danger: '#C81E1E',
  border: '#E5E7EB',
  borderStrong: '#D1D5DB',
  overlay: 'rgba(11, 11, 12, 0.4)',
} as const;

export type ColorName = keyof typeof colors;

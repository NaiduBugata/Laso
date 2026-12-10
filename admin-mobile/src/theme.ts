export interface AdminTheme {
  mode: 'light' | 'dark';
  navy: string;
  green: string;
  onPrimary: string;
  selectionBg: string;
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderControl: string;
  text: string;
  textMuted: string;
  danger: string;
  dangerBg: string;
  warning: string;
  warningBg: string;
  info: string;
  infoBg: string;
}

// Exact LaSO Rider Colors (constants/Colors.ts)
export const LIGHT_THEME: AdminTheme = {
  mode: 'light',
  navy: '#0B2B57',
  green: '#087A3E',
  onPrimary: '#FFFFFF',
  selectionBg: '#E9F7EF',
  bg: '#F5F8FA',
  surface: '#FFFFFF',
  surfaceAlt: '#EDF2F6',
  border: '#D8E1E8',
  borderControl: '#7C8B9D',
  text: '#0B2B57',
  textMuted: '#526174',
  danger: '#B42318',
  dangerBg: '#FFF0EE',
  warning: '#8A5200',
  warningBg: '#FFF4D6',
  info: '#175CD3',
  infoBg: '#EAF2FF',
};

export const DARK_THEME: AdminTheme = {
  mode: 'dark',
  navy: '#0B2B57',
  green: '#4ADE80',
  onPrimary: '#052E16',
  selectionBg: '#103523',
  bg: '#0B1420',
  surface: '#132235',
  surfaceAlt: '#1B2E44',
  border: '#2A4058',
  borderControl: '#71839A',
  text: '#F4F7FB',
  textMuted: '#B4C1D2',
  danger: '#FDA29B',
  dangerBg: '#3B2026',
  warning: '#FACC15',
  warningBg: '#352B12',
  info: '#93C5FD',
  infoBg: '#172E4D',
};

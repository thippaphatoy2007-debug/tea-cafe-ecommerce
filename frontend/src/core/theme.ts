import { Platform, ViewStyle } from 'react-native';

export const colors = {
  background: '#FAF7F2',       // Warm Cream
  surface: '#FFFFFF',          // Pure White Card
  surfaceMuted: '#F2ECE1',     // Soft Oat Cream
  primary: '#1B4D3E',          // Deep Matcha Green (Contrast vs #FFFFFF >= 9.4:1)
  primaryDark: '#12362B',
  primarySoft: '#E6F0EC',
  onPrimary: '#FFFFFF',
  accent: '#9A5B25',           // Warm Tea Caramel / Gold-Brown (Contrast vs #FFFFFF >= 5.2:1)
  accentSoft: '#F9EFE4',
  onAccent: '#FFFFFF',
  textPrimary: '#1D2420',      // Deep Charcoal Leaf
  textSecondary: '#5A655F',    // Muted Sage Gray (Contrast vs #FFFFFF >= 5.7:1)
  border: '#E5DEC9',
  error: '#B91C1C',
  errorSurface: '#FEF2F2',
  success: '#166534',
  successSurface: '#F0FDF4',
  warning: '#B45309',
  warningSurface: '#FFFBEB',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 20,
  pill: 999,
} as const;

export const typography = {
  title: 24,
  subtitle: 18,
  body: 15,
  caption: 13,
} as const;

export const touchTarget = {
  minWidth: 48,
  minHeight: 48,
} as const;

export const cardShadow: ViewStyle = Platform.select({
  android: {
    elevation: 2,
  },
  default: {
    shadowColor: '#1B4D3E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 2,
  },
}) as ViewStyle;

export const buttonShadow: ViewStyle = Platform.select({
  android: {
    elevation: 2,
  },
  default: {
    shadowColor: '#1B4D3E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 2,
  },
}) as ViewStyle;

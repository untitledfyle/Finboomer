import React, { createContext, useContext } from 'react';

export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;

  primary: string;
  primaryHover: string;
  primaryForeground: string;
  primarySoft: string;
  primaryBorder: string;

  income: string;
  incomeSoft: string;
  incomeBorder: string;

  expense: string;
  expenseSoft: string;
  expenseBorder: string;

  amber: string;
  amberSoft: string;

  text: string;
  textMuted: string;
  textSubtle: string;
  overlay: string;
}

export const lightColors: ThemeColors = {
  background: '#F5F3EC',
  surface: '#FFFFFF',
  surfaceElevated: '#FAF9F5',
  surfaceMuted: '#EFECE4',
  border: '#E5E1D6',
  borderStrong: '#D3CEC0',

  primary: '#1E6F43',
  primaryHover: '#175935',
  primaryForeground: '#FFFFFF',
  primarySoft: '#E6F0EA',
  primaryBorder: '#C7DFD0',

  income: '#15803D',
  incomeSoft: '#E7F5EC',
  incomeBorder: '#C3E6CE',

  expense: '#C6362C',
  expenseSoft: '#FBEAE8',
  expenseBorder: '#F2C5C1',

  amber: '#B45309',
  amberSoft: '#FEF3C7',

  text: '#181A18',
  textMuted: '#5C615C',
  textSubtle: '#858A85',
  overlay: 'rgba(24, 26, 24, 0.42)',
};

export const darkColors: ThemeColors = {
  background: '#0E1014',
  surface: '#161920',
  surfaceElevated: '#1C2029',
  surfaceMuted: '#1A1E26',
  border: '#262A35',
  borderStrong: '#343A49',

  primary: '#F59E0B',
  primaryHover: '#FBBF24',
  primaryForeground: '#0E1014',
  primarySoft: '#2A2112',
  primaryBorder: '#473517',

  income: '#34D399',
  incomeSoft: '#132A22',
  incomeBorder: '#1F4A3A',

  expense: '#FB7185',
  expenseSoft: '#311720',
  expenseBorder: '#4F2433',

  amber: '#F59E0B',
  amberSoft: '#2A2112',

  text: '#F3F4F6',
  textMuted: '#9CA3AF',
  textSubtle: '#6B7280',
  overlay: 'rgba(0, 0, 0, 0.65)',
};

// Backwards-compatible default alias used by older components
export const colors = lightColors;

export const spacing = {
  screenX: 18,
  cardGap: 14,
  cardPad: 16,
  radius: 16,
  radiusSm: 12,
  radiusPill: 999,
} as const;

interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'light',
  isDark: false,
  colors: lightColors,
  setMode: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({
  mode,
  setMode,
  children,
}: {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  children: React.ReactNode;
}) {
  const isDark = mode === 'dark';
  const value: ThemeContextValue = {
    mode,
    isDark,
    colors: isDark ? darkColors : lightColors,
    setMode,
    toggleTheme: () => setMode(isDark ? 'light' : 'dark'),
  };

  return React.createElement(ThemeContext.Provider, { value }, children);
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

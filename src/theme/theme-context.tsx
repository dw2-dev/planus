import { createContext, use, useState, type ReactNode } from 'react';

import { readLocal, writeLocal } from '@/lib/storage';
import { defaultThemeKey, isThemeKey, themes, type AppTheme, type ThemeKey } from '@/theme/themes';

const STORAGE_KEY = 'planus.theme';

type ThemeContextValue = {
  themeKey: ThemeKey;
  theme: AppTheme;
  setThemeKey: (key: ThemeKey) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readSavedThemeKey(): ThemeKey {
  const saved = readLocal(STORAGE_KEY);
  return isThemeKey(saved) ? saved : defaultThemeKey;
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [themeKey, setKey] = useState<ThemeKey>(readSavedThemeKey);

  const setThemeKey = (key: ThemeKey) => {
    setKey(key);
    writeLocal(STORAGE_KEY, key);
  };

  return (
    <ThemeContext value={{ themeKey, theme: themes[themeKey], setThemeKey }}>
      {children}
    </ThemeContext>
  );
}

export function useAppTheme(): ThemeContextValue {
  const value = use(ThemeContext);
  if (!value) throw new Error('useAppTheme은 AppThemeProvider 안에서만 쓸 수 있다');
  return value;
}

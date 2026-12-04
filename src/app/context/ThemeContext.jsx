'use client';

import React, { createContext, useContext, useEffect, useCallback, useSyncExternalStore } from 'react';
import { Capacitor, SystemBarType, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { nativeVoiceCall } from '@/app/lib/nativeVoiceCall';

const THEME_STORAGE_KEY = 'melachow-theme';
const THEME_EVENT = 'melachow-theme-change';

const ThemeContext = createContext({
  theme: 'light',
  isDark: false,
  toggleTheme: () => {},
  setTheme: () => {},
});

const getClientThemeSnapshot = () => {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {}
  return 'light';
};

const getServerThemeSnapshot = () => 'light';

const subscribeTheme = (callback) => {
  if (typeof window === 'undefined') return () => {};
  const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const handleStorage = (e) => {
    if (!e.key || e.key === THEME_STORAGE_KEY) callback();
  };
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener('storage', handleStorage);
  if (media && typeof media.addEventListener === 'function') {
    media.addEventListener('change', callback);
  }
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener('storage', handleStorage);
    if (media && typeof media.removeEventListener === 'function') {
      media.removeEventListener('change', callback);
    }
  };
};

const applyThemeToDocumentAndSystemBars = (nextTheme) => {
  if (typeof window === 'undefined') return;

  const isDark = nextTheme === 'dark';
  const color = isDark ? '#09090b' : '#ffffff';

  document.documentElement.style.setProperty('--system-surface', color);
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  if (isDark) {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }

  let themeMeta = document.querySelector('meta[name="theme-color"]');
  if (!themeMeta) {
    themeMeta = document.createElement('meta');
    themeMeta.setAttribute('name', 'theme-color');
    document.head.appendChild(themeMeta);
  }
  themeMeta.setAttribute('content', color);

  if (!Capacitor.isNativePlatform()) return;

  const barStyle = isDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  Promise.all([
    nativeVoiceCall.syncSystemBarsTheme(isDark),
    SystemBars.show({ bar: SystemBarType.StatusBar }).catch(() => {}),
    SystemBars.show({ bar: SystemBarType.NavigationBar }).catch(() => {}),
    SystemBars.setStyle({ bar: SystemBarType.StatusBar, style: barStyle }).catch(() => {}),
    SystemBars.setStyle({ bar: SystemBarType.NavigationBar, style: barStyle }).catch(() => {}),
  ]).catch((error) => console.warn('[Theme] Could not update native system bars:', error));
};

export const useTheme = () => useContext(ThemeContext);

export const ThemeProvider = ({ children }) => {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot
  );

  const setTheme = useCallback((next) => {
    const normalized = next === 'dark' ? 'dark' : 'light';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {}
    applyThemeToDocumentAndSystemBars(normalized);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(THEME_EVENT));
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const current = getClientThemeSnapshot();
    const next = current === 'dark' ? 'light' : 'dark';
    setTheme(next);
  }, [setTheme]);

  useEffect(() => {
    applyThemeToDocumentAndSystemBars(theme);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, isDark: theme === 'dark', toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

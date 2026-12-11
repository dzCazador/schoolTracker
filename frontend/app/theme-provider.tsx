'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type Appearance = 'light' | 'dark' | 'navy' | 'gray' | 'black';
export type Theme = 'light' | 'dark';

export const APPEARANCES: { id: Appearance; label: string }[] = [
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Oscuro' },
  { id: 'navy', label: 'Navy' },
  { id: 'gray', label: 'Gris' },
  { id: 'black', label: 'Negro' },
];

const STORAGE_KEY = 'theme';
const DARK_BASE: readonly Appearance[] = ['dark', 'navy', 'gray', 'black'];
const DATA_THEME: readonly Appearance[] = ['navy', 'gray', 'black'];
const DARK_MQ = '(prefers-color-scheme: dark)';

export function baseTheme(appearance: Appearance): Theme {
  return DARK_BASE.includes(appearance) ? 'dark' : 'light';
}

function isAppearance(value: unknown): value is Appearance {
  return typeof value === 'string' && APPEARANCES.some((a) => a.id === value);
}

/** Aplica la apariencia sobre <html>: clase .dark (base claro/oscuro) + data-theme (navy/gris/negro). */
export function applyAppearance(appearance: Appearance) {
  const html = document.documentElement;
  html.classList.toggle('dark', baseTheme(appearance) === 'dark');
  if (DATA_THEME.includes(appearance)) {
    html.setAttribute('data-theme', appearance);
  } else {
    html.removeAttribute('data-theme');
  }
}

export function readAppearance(): Appearance {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isAppearance(stored)) return stored;
  } catch {
    // ignore
  }
  return typeof window !== 'undefined' && window.matchMedia(DARK_MQ).matches
    ? 'dark'
    : 'light';
}

function getServerSnapshot(): Appearance {
  return 'light';
}

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function handleExternalChange() {
  applyAppearance(readAppearance());
  emit();
}

function subscribeToStore(callback: () => void) {
  listeners.add(callback);
  window.addEventListener('storage', handleExternalChange);
  const mq = window.matchMedia(DARK_MQ);
  mq.addEventListener('change', handleExternalChange);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', handleExternalChange);
    mq.removeEventListener('change', handleExternalChange);
  };
}

export function useTheme() {
  const appearance = useSyncExternalStore(subscribeToStore, readAppearance, getServerSnapshot);
  const theme = baseTheme(appearance);

  const setAppearance = useCallback((next: Appearance) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
    applyAppearance(next);
    emit();
  }, []);

  const toggleTheme = useCallback(() => {
    setAppearance(readAppearance() === 'light' ? 'dark' : 'light');
  }, [setAppearance]);

  return { theme, appearance, setAppearance, toggleTheme };
}

'use client';

import { useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { APPEARANCES, applyAppearance, useTheme } from './theme-provider';
import type { Appearance } from './theme-provider';

interface PreviewColors {
  bg: string;
  surface: string;
  text: string;
  accent: string;
}

/* Iconos SVG mínimos (sin lucide): trazo currentColor, equivalentes a los
   de la referencia (sol, luna, ancla, contraste, círculo). */
function SunIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <line x1="12" y1="2" x2="12" y2="4" />
      <line x1="12" y1="20" x2="12" y2="22" />
      <line x1="4.93" y1="4.93" x2="6.34" y2="6.34" />
      <line x1="17.66" y1="17.66" x2="19.07" y2="19.07" />
      <line x1="2" y1="12" x2="4" y2="12" />
      <line x1="20" y1="12" x2="22" y2="12" />
      <line x1="6.34" y1="17.66" x2="4.93" y2="19.07" />
      <line x1="19.07" y1="4.93" x2="17.66" y2="6.34" />
    </svg>
  );
}

function MoonIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

function AnchorIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="5" r="3" />
      <line x1="12" y1="22" x2="12" y2="8" />
      <path d="M5 12H2a10 10 0 0 0 20 0h-3" />
    </svg>
  );
}

function ContrastIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
      <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
    </svg>
  );
}

function BlackCircleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="currentColor" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

const PREVIEWS: Record<
  Appearance,
  { icon: ComponentType<{ className?: string }>; colors: PreviewColors }
> = {
  light: {
    icon: SunIcon,
    colors: { bg: '#ffffff', surface: '#f1f5f9', text: '#334155', accent: '#2563eb' },
  },
  dark: {
    icon: MoonIcon,
    colors: { bg: '#0f172a', surface: '#1e293b', text: '#cbd5e1', accent: '#3b82f6' },
  },
  navy: {
    icon: AnchorIcon,
    colors: { bg: '#0d1030', surface: '#1c2150', text: '#c7d2fe', accent: '#5468ff' },
  },
  gray: {
    icon: ContrastIcon,
    colors: { bg: '#1a1a1d', surface: '#3a3a3f', text: '#d4d4d8', accent: '#3b82f6' },
  },
  black: {
    icon: BlackCircleIcon,
    colors: { bg: '#000000', surface: '#141414', text: '#e5e5e5', accent: '#60a5fa' },
  },
};

function AppearancePreview({ appearance }: { appearance: Appearance }) {
  const { colors } = PREVIEWS[appearance];
  return (
    <span
      aria-hidden
      className="flex h-10 w-full overflow-hidden rounded-lg border border-slate-200"
      style={{ backgroundColor: colors.bg }}
    >
      <span className="flex w-1/4 flex-col gap-1 p-1.5" style={{ backgroundColor: colors.surface }}>
        <span className="h-1.5 w-full rounded-full" style={{ backgroundColor: colors.accent }} />
        <span className="h-1.5 w-3/4 rounded-full opacity-50" style={{ backgroundColor: colors.text }} />
        <span className="h-1.5 w-3/4 rounded-full opacity-50" style={{ backgroundColor: colors.text }} />
      </span>
      <span className="flex flex-1 flex-col gap-1 p-1.5">
        <span className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: colors.text }} />
        <span className="h-4 w-full rounded" style={{ backgroundColor: colors.surface }} />
        <span className="mt-auto h-1.5 w-1/2 rounded-full" style={{ backgroundColor: colors.accent }} />
      </span>
    </span>
  );
}

/**
 * Selector de apariencia (portado de la referencia, sin shadcn/lucide).
 * Las clases van sin variantes `dark:` a propósito: la escala slate se
 * invierte en `.dark` (ver globals.css), así que alcanza con los tonos
 * claros habituales. El popover abre hacia abajo porque el pie de la
 * barra lateral no está fijo al viewport: hacia arriba se recortaría.
 */
export default function AppearanceDropdown({
  variant = 'sidebar',
}: {
  variant?: 'sidebar' | 'compact';
}) {
  const { appearance, setAppearance } = useTheme();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Respaldo: el script del <head> aplica la apariencia antes del primer
  // paint; esto garantiza la persistencia tras hidratar si ese script
  // estuviera bloqueado (p. ej. por CSP).
  useEffect(() => {
    applyAppearance(appearance);
  }, [appearance]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const triggerClassName =
    variant === 'sidebar'
      ? 'inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400'
      : 'inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400';

  const popoverClassName =
    variant === 'sidebar'
      ? 'absolute left-0 top-full z-50 mt-2 w-full min-w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg'
      : 'absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg';

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={triggerClassName}
        aria-label="Cambiar apariencia"
        title="Cambiar apariencia"
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <ContrastIcon className="h-4 w-4 shrink-0" />
        Apariencia
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Apariencia"
          className={popoverClassName}
        >
          <p className="px-1 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Apariencia
          </p>
          <div className="grid grid-cols-2 gap-2">
            {APPEARANCES.map((option) => {
              const { icon: Icon } = PREVIEWS[option.id];
              const selected = option.id === appearance;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    setAppearance(option.id);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  aria-pressed={selected}
                  className={[
                    'group relative cursor-pointer rounded-xl border p-1.5 text-left transition focus:outline-none focus:ring-2 focus:ring-slate-400',
                    selected
                      ? 'border-blue-500 ring-1 ring-blue-500/40'
                      : 'border-slate-200 hover:border-slate-300',
                  ].join(' ')}
                >
                  <AppearancePreview appearance={option.id} />
                  <span className="mt-1.5 flex items-center gap-1 px-0.5 pb-0.5 text-xs font-medium text-slate-600">
                    <Icon className="h-3 w-3 shrink-0" />
                    {option.label}
                    {selected && <CheckIcon className="ml-auto h-3.5 w-3.5 text-blue-600" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

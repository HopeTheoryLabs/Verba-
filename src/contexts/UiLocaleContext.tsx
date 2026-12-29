import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  applyUiLocaleToDocument,
  getUiLocaleDir,
  readInitialUiLocale,
  UI_LOCALE_STORAGE_KEY,
  UI_LOCALES,
  UI_STRINGS,
  type UiLocale,
  type UiStrings,
} from '../utils/i18n';

interface UiLocaleContextValue {
  locale: UiLocale;
  dir: 'ltr' | 'rtl';
  setLocale: (next: UiLocale) => void;
  toggleLocale: () => void;
  t: UiStrings;
}

const UiLocaleContext = createContext<UiLocaleContextValue>({
  locale: 'en',
  dir: 'ltr',
  setLocale: () => undefined,
  toggleLocale: () => undefined,
  t: UI_STRINGS.en,
});

export function UiLocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<UiLocale>(() => readInitialUiLocale());

  useEffect(() => {
    applyUiLocaleToDocument(locale);
    try {
      window.localStorage.setItem(UI_LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage errors
    }
  }, [locale]);

  const value = useMemo<UiLocaleContextValue>(
    () => ({
      locale,
      dir: getUiLocaleDir(locale),
      setLocale,
      toggleLocale: () =>
        setLocale((prev) => {
          const idx = UI_LOCALES.findIndex((item) => item.code === prev);
          return UI_LOCALES[(idx + 1) % UI_LOCALES.length].code;
        }),
      t: UI_STRINGS[locale],
    }),
    [locale],
  );

  return <UiLocaleContext.Provider value={value}>{children}</UiLocaleContext.Provider>;
}

export function useUiLocale(): UiLocaleContextValue {
  return useContext(UiLocaleContext);
}

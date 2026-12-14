import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { UILanguage } from '../types/card';
import { translate, type TranslationKey } from './core';

export {
  getDocumentHtmlLang,
  getLocaleCode,
  getStoredUiLanguage,
  isValidUiLanguage,
  persistStoredUiLanguage,
  translate,
  UI_LANGUAGE_STORAGE_KEY,
  type TranslationKey,
} from './core';

export interface I18nContextValue {
  lang: UILanguage;
  setLang: (lang: UILanguage) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'zh',
  setLang: () => {},
  t: (key, vars) => translate('zh', key, vars),
});

export function I18nProvider({
  lang,
  onChange,
  children,
}: {
  lang: UILanguage;
  onChange: (lang: UILanguage) => void;
  children: ReactNode;
}) {
  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang: onChange,
      t: (key, vars) => translate(lang, key, vars),
    }),
    [lang, onChange],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

import type { UILanguage } from '../types/card';
import { en } from './en';
import { ja } from './ja';
import { zh, type TranslationKey } from './zh';

export type { TranslationKey };

export const UI_LANGUAGE_STORAGE_KEY = 'ws-card-maker-ui-lang';

const DICTS: Record<UILanguage, Record<TranslationKey, string>> = {
  zh,
  ja,
  en,
};

export function isValidUiLanguage(val: unknown): val is UILanguage {
  return val === 'zh' || val === 'ja' || val === 'en';
}

export function getStoredUiLanguage(): UILanguage {
  if (typeof window === 'undefined') return 'zh';
  try {
    const raw = window.localStorage.getItem(UI_LANGUAGE_STORAGE_KEY);
    if (isValidUiLanguage(raw)) return raw;
  } catch {
    // Ignore storage read errors
  }
  return 'zh';
}

export function persistStoredUiLanguage(lang: UILanguage): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage write errors
  }
}

export function getDocumentHtmlLang(lang: UILanguage): string {
  switch (lang) {
    case 'ja':
      return 'ja';
    case 'en':
      return 'en';
    default:
      return 'zh-CN';
  }
}

export function getLocaleCode(lang: UILanguage): string {
  switch (lang) {
    case 'ja':
      return 'ja-JP';
    case 'en':
      return 'en-US';
    default:
      return 'zh-CN';
  }
}

export function translate(
  lang: UILanguage,
  key: TranslationKey,
  vars?: Record<string, string | number>,
): string {
  const dict = DICTS[lang] ?? DICTS.zh;
  let template = dict[key] ?? DICTS.zh[key] ?? key;
  if (vars) {
    template = template.replace(/\{(\w+)\}/g, (_match, name: string) =>
      vars[name] !== undefined ? String(vars[name]) : `{${name}}`,
    );
  }
  return template;
}

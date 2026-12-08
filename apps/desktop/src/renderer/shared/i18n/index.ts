import { useSyncExternalStore } from 'react';
import { zhCN } from './locales/zh-CN';

/** Resolved UI locale used for translation. */
export type Locale = 'ko' | 'zh-CN';
/** User-facing choice, including automatic system detection. */
export type LocalePreference = 'system' | Locale;
export type TranslateParams = Record<string, string | number>;

export const localeStorageKey = 'metis.locale.v1';
export const supportedLocales: { id: LocalePreference; label: string }[] = [
  { id: 'system', label: '시스템 설정 따름' },
  { id: 'ko', label: '한국어' },
  { id: 'zh-CN', label: '简体中文' }
];

const dictionaries: Partial<Record<Locale, Record<string, string>>> = { 'zh-CN': zhCN };
const listeners = new Set<() => void>();

function isLocalePreference(value: string | null | undefined): value is LocalePreference {
  return value === 'system' || value === 'ko' || value === 'zh-CN';
}

/** Resolve the system language to a supported UI locale. */
export function resolveLocale(preference: LocalePreference, language = globalThis.navigator?.language ?? ''): Locale {
  if (preference !== 'system') return preference;
  return language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'ko';
}

function readPreference(): LocalePreference {
  try {
    const saved = globalThis.localStorage?.getItem(localeStorageKey);
    if (isLocalePreference(saved)) return saved;
  } catch { /* Storage may be unavailable in private contexts. */ }
  return 'system';
}

let currentPreference: LocalePreference = readPreference();

function syncDocumentLanguage(): void {
  try { globalThis.document?.documentElement.setAttribute('lang', getLocale()); } catch { /* Non-DOM environments. */ }
}

function notify(): void {
  syncDocumentLanguage();
  listeners.forEach(listener => listener());
}

syncDocumentLanguage();

try {
  globalThis.window?.addEventListener?.('languagechange', () => {
    if (currentPreference !== 'system') return;
    notify();
  });
} catch { /* Some hosts do not expose languagechange. */ }

export function getLocale(): Locale { return resolveLocale(currentPreference); }

export function getLocalePreference(): LocalePreference { return currentPreference; }

export function setLocalePreference(next: LocalePreference): void {
  if (!isLocalePreference(next) || next === currentPreference) return;
  currentPreference = next;
  try { globalThis.localStorage?.setItem(localeStorageKey, next); } catch { /* Keep the change in memory. */ }
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function getServerSnapshot(): Locale { return 'ko'; }
function getServerPreference(): LocalePreference { return 'system'; }

/** Pure translation helper; exported for tests and non-React call sites. */
export function translate(locale: Locale, source: string, params?: TranslateParams): string {
  const template = locale === 'ko' ? source : dictionaries[locale]?.[source] ?? source;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) => key in params ? String(params[key]) : match);
}

/** Translate using the current resolved locale without subscribing to changes. */
export function t(source: string, params?: TranslateParams): string {
  return translate(getLocale(), source, params);
}

export function useI18n() {
  const locale = useSyncExternalStore(subscribe, getLocale, getServerSnapshot);
  const localePreference = useSyncExternalStore(subscribe, getLocalePreference, getServerPreference);
  return {
    locale,
    localePreference,
    setLocalePreference,
    t: (source: string, params?: TranslateParams) => translate(locale, source, params)
  };
}

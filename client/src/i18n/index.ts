import { en } from './en';
import { km } from './km';

export type Language = 'en' | 'km';
export type TranslationKey = keyof typeof en;

export const translations: Record<Language, Record<TranslationKey, string>> = {
  en,
  km,
};

export type TranslationVars = Record<string, string | number>;

export function translate(
  language: Language,
  key: TranslationKey,
  vars?: TranslationVars
): string {
  const template = translations[language][key] ?? translations.en[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    vars[name] !== undefined ? String(vars[name]) : match
  );
}

export function hasTranslation(key: string): key is TranslationKey {
  return key in en;
}

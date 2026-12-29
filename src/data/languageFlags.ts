/**
 * ISO 3166-1 alpha-2 country codes matching the MIT-licensed SVGs bundled
 * from lipis/flag-icons inside /public/assets/open-source/flags/.
 */
export const LANGUAGE_FLAG_COUNTRY: Record<string, string> = {
  en: 'gb',
  ja: 'jp',
  es: 'es',
  fr: 'fr',
  zh: 'cn',
  ko: 'kr',
  de: 'de',
  it: 'it',
  pt: 'br',
  ar: 'sa',
  hi: 'in',
  bn: 'bd',
  th: 'th',
  vi: 'vn',
  tr: 'tr',
  nl: 'nl',
  el: 'gr',
  id: 'id',
  pl: 'pl',
};

export function getLanguageFlagPath(langCode: string): string {
  const normalized = langCode.trim().toLowerCase().split('-')[0];
  const country = LANGUAGE_FLAG_COUNTRY[normalized] ?? 'gb';
  return `/assets/open-source/flags/${country}.svg`;
}

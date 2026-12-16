import { enMessages } from './messages/en';
import { svMessages, type MessageCatalog, type MessageKey } from './messages/sv';
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  type Locale
} from './types';

export {
  DEFAULT_LOCALE,
  HubSettingsPatchSchema,
  HubSettingsSchema,
  LocaleSchema,
  SUPPORTED_LOCALES,
  type HubSettings,
  type HubSettingsPatch,
  type Locale,
  type LocaleOption
} from './types';
export type { MessageCatalog, MessageKey } from './messages/sv';

export const MESSAGES: Record<Locale, MessageCatalog> = {
  sv: svMessages,
  en: enMessages
};

export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>
): string {
  const catalog = MESSAGES[locale] ?? MESSAGES[DEFAULT_LOCALE];
  const template = catalog[key] ?? MESSAGES[DEFAULT_LOCALE][key];
  if (!params) return template;

  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

export function getIntlLocale(locale: Locale): string {
  return SUPPORTED_LOCALES.find((l) => l.code === locale)?.intlLocale ?? 'sv-SE';
}

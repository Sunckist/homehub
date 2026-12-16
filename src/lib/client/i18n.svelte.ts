import { hubStore } from './hub-store.svelte';
import { getIntlLocale, translate, type Locale, type MessageKey } from '$lib/shared/i18n';

export function t(key: MessageKey, params?: Record<string, string | number>): string {
  return translate(hubStore.locale, key, params);
}

export function currentLocale(): Locale {
  return hubStore.locale;
}

export function currentIntlLocale(): string {
  return getIntlLocale(hubStore.locale);
}

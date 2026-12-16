import { z } from 'zod';

export const LocaleSchema = z.enum(['sv', 'en']);
export type Locale = z.infer<typeof LocaleSchema>;

export const DEFAULT_LOCALE: Locale = 'sv';

export interface LocaleOption {
  code: Locale;
  label: string;
  intlLocale: string;
}

export const SUPPORTED_LOCALES: readonly LocaleOption[] = [
  { code: 'sv', label: 'Svenska', intlLocale: 'sv-SE' },
  { code: 'en', label: 'English', intlLocale: 'en-GB' }
] as const;

export const HubSettingsSchema = z.object({
  locale: LocaleSchema.default(DEFAULT_LOCALE)
});
export type HubSettings = z.infer<typeof HubSettingsSchema>;

export const HubSettingsPatchSchema = z.object({
  locale: LocaleSchema.optional()
});
export type HubSettingsPatch = z.infer<typeof HubSettingsPatchSchema>;

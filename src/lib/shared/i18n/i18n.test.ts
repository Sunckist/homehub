import { describe, expect, it } from 'vitest';
import { getIntlLocale, MESSAGES, SUPPORTED_LOCALES, translate, type MessageKey } from './index';

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{(\w+)\}/g) ?? [];
  return [...new Set(matches)].sort();
}

describe('i18n catalogs and translation helper', () => {
  it('defines matching non-empty keys and placeholders across all supported locales', () => {
    const baseKeys = Object.keys(MESSAGES.sv).sort() as MessageKey[];

    for (const locale of SUPPORTED_LOCALES) {
      const catalog = MESSAGES[locale.code];
      const keys = Object.keys(catalog).sort() as MessageKey[];
      expect(keys).toEqual(baseKeys);

      for (const key of baseKeys) {
        expect(catalog[key].trim().length, `${locale.code}.${key} should be non-empty`).toBeGreaterThan(0);
        expect(
          extractPlaceholders(catalog[key]),
          `placeholders mismatch for ${locale.code}.${key}`
        ).toEqual(extractPlaceholders(MESSAGES.sv[key]));
      }
    }
  });

  it('interpolates parameters cleanly in both Swedish and English', () => {
    expect(translate('sv', 'toast.sceneActivated', { name: 'Bioläge' })).toBe(
      'Aktiverade scenen "Bioläge"'
    );
    expect(translate('en', 'toast.sceneActivated', { name: 'Movie Mode' })).toBe(
      'Activated scene "Movie Mode"'
    );
    expect(translate('en', 'system.deviceCount', { count: 4 })).toBe('4 devices');
  });

  it('returns appropriate Intl locales for date/time formatting', () => {
    expect(getIntlLocale('sv')).toBe('sv-SE');
    expect(getIntlLocale('en')).toBe('en-GB');
  });
});

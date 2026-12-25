import { describe, expect, it } from 'vitest';
import {
  formatNumber,
  isPartialNumber,
  type NumberFormatOptions,
  parseNumber,
} from '../src/number-field/number.ts';

/*
 * What a number field shows reads back as the same number. A format without
 * decimals (pesos, yen, `maximumFractionDigits: 0`) does not show its decimal
 * mark, and a guess of `.` read the `12.500` of German or Spanish as 12.5.
 */

const money = (currency: string): NumberFormatOptions => ({ style: 'currency', currency });
const whole: NumberFormatOptions = { maximumFractionDigits: 0 };
const read = (text: string, locale: string, options?: NumberFormatOptions) =>
  parseNumber(text, locale, options);

describe('what a person types', () => {
  it.each<[string, NumberFormatOptions | undefined, string, number]>([
    ['es-CO', money('COP'), '12.500', 12500],
    ['es-CO', money('COP'), '1.250.000', 1250000],
    ['es-CO', money('COP'), '$ 12.500', 12500],
    ['es-CO', money('COP'), '12500', 12500],
    ['es-CO', money('COP'), '12,5', 12.5],
    ['es-CL', money('CLP'), '12.500', 12500],
    ['id-ID', money('IDR'), '12.500', 12500],
    ['de-DE', money('JPY'), '12.500', 12500],
    ['de-DE', whole, '12.500', 12500],
    ['de-DE', whole, '-1.250.000', -1250000],
    ['de-DE', { style: 'percent' }, '1.250 %', 12.5],
    ['de-DE', money('EUR'), '12.500,50', 12500.5],
    ['fr-FR', whole, '12 500', 12500],
    ['fr-FR', whole, '12\u202f500', 12500],
    ['hi-IN', money('JPY'), '12,34,567', 1234567],
    ['ar-EG', whole, '١٢٬٥٠٠', 12500],
    ['ar-EG', whole, '12٬500', 12500],
    ['en-US', money('JPY'), '12,500', 12500],
    ['en-US', money('JPY'), '12.5', 12.5],
  ])('%s %j "%s" is %d', (locale, options, text, value) => {
    expect(read(text, locale, options)).toEqual({ ok: true, value });
  });

  it('may be typed one character after another', () => {
    const text = '1.250.000';
    for (let end = 1; end <= text.length; end += 1) {
      expect(isPartialNumber(text.slice(0, end), 'es-CO', money('COP')), text.slice(0, end)).toBe(
        true
      );
    }
  });
});

const NAMED = ['es-CO', 'es-CL', 'id-ID', 'de-DE', 'fr-FR', 'de-CH', 'hi-IN', 'ar-EG', 'en-US'];

describe('what the field writes', () => {
  it.each(NAMED)('%s reads back, whole, negative, percent and money', (locale) => {
    for (const options of [undefined, whole, ...['COP', 'JPY', 'EUR', 'KWD'].map(money)]) {
      for (const value of [0, 7, 2500, 12500, -12500, 1250000, -1234567]) {
        const text = formatNumber(value, locale, options);
        expect(read(text, locale, options), text).toEqual({ ok: true, value });
      }
    }
    for (const value of [0.12, -0.12, 12.5]) {
      const text = formatNumber(value, locale, { style: 'percent' });
      expect(read(text, locale, { style: 'percent' }), text).toEqual({ ok: true, value });
    }
    for (const value of [12500.5, -0.25]) {
      const text = formatNumber(value, locale, money('EUR'));
      expect(read(text, locale, money('EUR')), text).toEqual({ ok: true, value });
    }
  });

  it('is never read as another number, in any language and currency of this engine', () => {
    const letters = [...'abcdefghijklmnopqrstuvwxyz'];
    const two = letters.flatMap((a) => letters.map((b) => a + b));
    const three = two.flatMap((start) => letters.map((c) => start + c));
    const languages = new Set(Intl.NumberFormat.supportedLocalesOf([...two, ...three]));
    const regions = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
    const known = two.map((code) => code.toUpperCase()).filter((code) => regions.of(code));
    /** Each language, and its regions that write numbers in another way. */
    const locales = [...languages].flatMap((language) => {
      const seen = new Set<string>();
      return [
        language,
        ...(language.includes('-') ? [] : known.map((r) => `${language}-${r}`)),
      ].filter((locale) => {
        const text = new Intl.NumberFormat(locale).format(-1234567.5);
        if (seen.has(text)) return false;
        seen.add(text);
        return true;
      });
    });
    const currencies = Intl.supportedValuesOf('currency');
    expect(languages.size).toBeGreaterThan(100);
    expect(currencies.length).toBeGreaterThan(100);

    const wrong: string[] = [];
    const refused = new Set<string>();
    let readBack = 0;
    for (const locale of locales) {
      for (const options of [undefined, whole, ...currencies.map(money)]) {
        for (const value of [-12500, 1250000]) {
          const text = formatNumber(value, locale, options);
          const parsed = read(text, locale, options);
          if (!parsed.ok) refused.add(text);
          else if (parsed.value !== value) wrong.push(`${locale} "${text}" is ${parsed.value}`);
          else readBack += 1;
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(readBack).toBeGreaterThan(refused.size * 50);
  }, 240_000);
});

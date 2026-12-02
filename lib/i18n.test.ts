import test from 'node:test';
import assert from 'node:assert/strict';
import { TRANSLATIONS, t, type TranslationKey } from './i18n';

function extractPlaceholders(str: string): string[] {
  return Array.from(str.matchAll(/\{(\w+)\}/g), (m) => m[1]).sort();
}

test('EN and VI dictionaries have identical keys, matching variable placeholders, and zero em-dashes', () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort() as TranslationKey[];
  const viKeys = Object.keys(TRANSLATIONS.vi).sort() as TranslationKey[];

  assert.deepEqual(viKeys, enKeys, 'VI and EN key sets must match');

  for (const key of enKeys) {
    const enVal = TRANSLATIONS.en[key];
    const viVal = TRANSLATIONS.vi[key];

    assert.ok(!enVal.includes('\u2014'), `EN string "${key}" must not contain em-dash`);
    assert.ok(!viVal.includes('\u2014'), `VI string "${key}" must not contain em-dash`);

    assert.deepEqual(
      extractPlaceholders(viVal),
      extractPlaceholders(enVal),
      `Placeholder mismatch for key "${key}": EN=${enVal} | VI=${viVal}`
    );
  }
});

test('t() interpolates variables cleanly in both EN and VI', () => {
  assert.equal(t('en', 'kitchen.filterLow', { count: 3 }), 'Low (3)');
  assert.equal(t('vi', 'kitchen.filterLow', { count: 3 }), 'Sắp hết (3)');
});

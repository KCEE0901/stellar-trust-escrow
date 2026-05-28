/**
 * localizationService.js
 *
 * Monitors the primary (English) locale dictionary and syncs translations
 * for all target languages using the configured translation API (DeepL or Google Translate).
 *
 * Supported env vars:
 *   TRANSLATION_PROVIDER   — 'deepl' | 'google' (default: 'deepl')
 *   DEEPL_API_KEY          — DeepL API key
 *   GOOGLE_TRANSLATE_KEY   — Google Cloud Translate API key
 *   LOCALES_DIR            — absolute path to frontend/i18n/locales (auto-resolved if omitted)
 *   PRIMARY_LOCALE         — source language code (default: 'en')
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ── Config ────────────────────────────────────────────────────────────────────

const LOCALES_DIR =
  process.env.LOCALES_DIR ||
  path.resolve(__dirname, '../../frontend/i18n/locales');

const PRIMARY_LOCALE = process.env.PRIMARY_LOCALE || 'en';

const TARGET_LOCALES = ['es', 'fr', 'de', 'ar', 'zh'];

// DeepL language codes differ slightly from our locale codes
const DEEPL_LANG_MAP = { es: 'ES', fr: 'FR', de: 'DE', ar: 'AR', zh: 'ZH' };
const GOOGLE_LANG_MAP = { es: 'es', fr: 'fr', de: 'de', ar: 'ar', zh: 'zh-CN' };

// ── Translation providers ─────────────────────────────────────────────────────

async function translateViaDeepL(text, targetLang) {
  const apiKey = process.env.DEEPL_API_KEY;
  if (!apiKey) throw new Error('DEEPL_API_KEY is not set');

  const body = new URLSearchParams({
    auth_key: apiKey,
    text,
    source_lang: PRIMARY_LOCALE.toUpperCase(),
    target_lang: DEEPL_LANG_MAP[targetLang] || targetLang.toUpperCase(),
  });

  const res = await fetch('https://api-free.deepl.com/v2/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`DeepL API error (${res.status}): ${err}`);
  }

  const data = await res.json();
  return data.translations?.[0]?.text ?? text;
}

async function translateViaGoogle(text, targetLang) {
  const apiKey = process.env.GOOGLE_TRANSLATE_KEY;
  if (!apiKey) throw new Error('GOOGLE_TRANSLATE_KEY is not set');

  const url = new URL('https://translation.googleapis.com/language/translate/v2');
  url.searchParams.set('key', apiKey);

  const res = await fetch(url.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      q: text,
      source: PRIMARY_LOCALE,
      target: GOOGLE_LANG_MAP[targetLang] || targetLang,
      format: 'text',
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Google Translate API error (${res.status}): ${err}`);
  }

  const data = await res.json();
  return data.data?.translations?.[0]?.translatedText ?? text;
}

async function translateText(text, targetLang) {
  const provider = (process.env.TRANSLATION_PROVIDER || 'deepl').toLowerCase();
  if (provider === 'google') return translateViaGoogle(text, targetLang);
  return translateViaDeepL(text, targetLang);
}

// ── Dictionary helpers ────────────────────────────────────────────────────────

function readLocale(locale) {
  const filePath = path.join(LOCALES_DIR, `${locale}.json`);
  if (!fs.existsSync(filePath)) return {};
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeLocale(locale, data) {
  const filePath = path.join(LOCALES_DIR, `${locale}.json`);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

/**
 * Flatten a nested object into dot-notation keys.
 * e.g. { a: { b: 'hello' } } → { 'a.b': 'hello' }
 */
function flatten(obj, prefix = '') {
  return Object.entries(obj).reduce((acc, [key, val]) => {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      Object.assign(acc, flatten(val, fullKey));
    } else {
      acc[fullKey] = val;
    }
    return acc;
  }, {});
}

/**
 * Reconstruct a nested object from dot-notation keys.
 */
function unflatten(flat) {
  const result = {};
  for (const [dotKey, val] of Object.entries(flat)) {
    const parts = dotKey.split('.');
    let cur = result;
    for (let i = 0; i < parts.length - 1; i++) {
      cur[parts[i]] = cur[parts[i]] || {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = val;
  }
  return result;
}

// ── Core sync logic ───────────────────────────────────────────────────────────

/**
 * Detect keys present in `source` but missing or empty in `target`.
 */
function detectMissingKeys(sourceFlat, targetFlat) {
  return Object.keys(sourceFlat).filter(
    (k) => !(k in targetFlat) || targetFlat[k] === '' || targetFlat[k] == null,
  );
}

/**
 * Translate all missing keys for a single target locale.
 * Returns the number of keys translated.
 */
async function syncLocale(targetLocale, sourceFlat) {
  const existing = readLocale(targetLocale);
  const existingFlat = flatten(existing);
  const missing = detectMissingKeys(sourceFlat, existingFlat);

  if (missing.length === 0) {
    console.log(`[localizationService] ${targetLocale}: up to date`);
    return 0;
  }

  console.log(`[localizationService] ${targetLocale}: translating ${missing.length} key(s)…`);

  const updated = { ...existingFlat };
  const errors = [];

  for (const key of missing) {
    try {
      updated[key] = await translateText(sourceFlat[key], targetLocale);
    } catch (err) {
      console.error(`[localizationService] ${targetLocale} key "${key}" failed: ${err.message}`);
      errors.push({ key, error: err.message });
      // Fallback: keep source text so the UI doesn't break
      updated[key] = sourceFlat[key];
    }
  }

  // Preserve key order from source, then append any extra target-only keys
  const ordered = {};
  for (const k of Object.keys(sourceFlat)) ordered[k] = updated[k] ?? sourceFlat[k];
  for (const k of Object.keys(updated)) if (!(k in ordered)) ordered[k] = updated[k];

  writeLocale(targetLocale, unflatten(ordered));
  console.log(`[localizationService] ${targetLocale}: wrote ${missing.length - errors.length} translation(s)`);
  return missing.length;
}

/**
 * Sync all target locales against the primary locale dictionary.
 * @returns {{ locale: string, translated: number }[]}
 */
async function syncAll() {
  const source = readLocale(PRIMARY_LOCALE);
  if (!source || Object.keys(source).length === 0) {
    throw new Error(`Primary locale file not found or empty: ${PRIMARY_LOCALE}.json`);
  }

  const sourceFlat = flatten(source);
  const results = [];

  for (const locale of TARGET_LOCALES) {
    const translated = await syncLocale(locale, sourceFlat);
    results.push({ locale, translated });
  }

  return results;
}

// ── File watcher ──────────────────────────────────────────────────────────────

let _watcherActive = false;

/**
 * Watch the primary locale file for changes and auto-sync on save.
 * Returns a cleanup function that stops the watcher.
 */
function watchAndSync() {
  if (_watcherActive) return () => {};

  const primaryFile = path.join(LOCALES_DIR, `${PRIMARY_LOCALE}.json`);
  console.log(`[localizationService] Watching ${primaryFile} for changes…`);

  let debounceTimer = null;
  const watcher = fs.watch(primaryFile, () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      console.log('[localizationService] Primary locale changed — syncing…');
      try {
        const results = await syncAll();
        console.log('[localizationService] Sync complete:', results);
      } catch (err) {
        console.error('[localizationService] Sync failed:', err.message);
      }
    }, 300);
  });

  _watcherActive = true;
  return () => {
    watcher.close();
    _watcherActive = false;
    console.log('[localizationService] Watcher stopped.');
  };
}

// ── Exports ───────────────────────────────────────────────────────────────────

export { syncAll, syncLocale, watchAndSync, flatten, unflatten, detectMissingKeys, translateText };

export default { syncAll, syncLocale, watchAndSync };

// Tiny, dependency-free i18n: flat dotted keys, {placeholders}, CLDR plural forms, RTL, lazy-loaded languages.
// (vue-i18n compiles messages with `new Function`, which our Content-Security-Policy forbids.)
import { ref, shallowRef } from 'vue'
import en from './locales/en.json'

export const LOCALES = [
  { code: 'en', name: 'English', dir: 'ltr', tag: 'en' },
  { code: 'fr', name: 'Français', dir: 'ltr', tag: 'fr' },
  { code: 'es', name: 'Español', dir: 'ltr', tag: 'es' },
  { code: 'el', name: 'Ελληνικά', dir: 'ltr', tag: 'el' },
  { code: 'ru', name: 'Русский', dir: 'ltr', tag: 'ru' },
  { code: 'it', name: 'Italiano', dir: 'ltr', tag: 'it' },
  // Latin digits keep numbers consistent with the speed/size readouts
  { code: 'ar', name: 'العربية', dir: 'rtl', tag: 'ar-u-nu-latn' }
]

const loaders = {
  fr: () => import('./locales/fr.json'),
  es: () => import('./locales/es.json'),
  el: () => import('./locales/el.json'),
  ru: () => import('./locales/ru.json'),
  it: () => import('./locales/it.json'),
  ar: () => import('./locales/ar.json')
}

const STORAGE_KEY = 'surge.locale'
export const locale = ref('en')
const dictionaries = shallowRef({ en })
const pluralCache = {}

const info = code => LOCALES.find(l => l.code === code) || LOCALES[0]
export const localeInfo = () => info(locale.value)
export const intlTag = () => info(locale.value).tag
export const isRtl = () => info(locale.value).dir === 'rtl'

const pluralRules = () => (pluralCache[locale.value] ||= new Intl.PluralRules(info(locale.value).tag))

/** Translate `key`. Plural messages are objects keyed by CLDR category; `n` (or `count`) selects the form. */
export function t (key, params) {
  // 'qps' is an unlisted pseudo-locale used to find untranslated strings: [[English]]
  const pseudo = locale.value === 'qps'
  const dict = dictionaries.value[pseudo ? 'en' : locale.value]
  let v = dict?.[key] ?? en[key]
  if (v === undefined) return key
  if (typeof v === 'object') {
    const n = Number(params?.n ?? params?.count ?? 0)
    v = v[pluralRules().select(n)] ?? v.other ?? Object.values(v)[0]
  }
  const out = params ? v.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined ? params[k] : m)) : v
  return pseudo ? `⟦${out}⟧` : out
}

// The four starter categories are stored with English names; show them translated until the user renames them
const STARTER_CATEGORIES = { movies: 'Movies', music: 'Music', software: 'Software', books: 'Books' }
export const catLabel = c => (c && STARTER_CATEGORIES[c.id] === c.name ? t(`cat.${c.id}`) : (c?.name ?? ''))

export async function setLocale (code) {
  if (code !== 'qps' && !LOCALES.some(l => l.code === code)) code = 'en'
  if (code !== 'en' && code !== 'qps' && !dictionaries.value[code]) {
    try {
      const mod = await loaders[code]()
      dictionaries.value = { ...dictionaries.value, [code]: mod.default }
    } catch (err) {
      console.error('Could not load language', code, err)
      code = 'en'
    }
  }
  locale.value = code
  const l = info(code)
  document.documentElement.lang = l.tag.split('-u-')[0]
  document.documentElement.dir = l.dir
  document.title = t('app.title')
  try { localStorage.setItem(STORAGE_KEY, code) } catch { /* private mode */ }
  window.surgeDesktop?.setLocale?.(code)
}

function detect () {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && (saved === 'qps' || LOCALES.some(l => l.code === saved))) return saved
  } catch { /* ignore */ }
  for (const lang of navigator.languages || [navigator.language]) {
    const hit = LOCALES.find(l => lang?.toLowerCase().startsWith(l.code))
    if (hit) return hit.code
  }
  return 'en'
}

export async function initI18n () {
  const q = new URLSearchParams(location.search).get('lang')
  await setLocale(q || detect())
}

export default {
  install (app) {
    app.config.globalProperties.$t = t
    app.config.globalProperties.$cat = catLabel
  }
}

/** Human text for an API error: localized by `code` when we have a translation, otherwise the server's message. */
export function errText (e) {
  const msg = e?.message ?? e?.error ?? String(e)
  if (!e?.code) return msg
  const k = `error.${e.code}`
  const s = t(k, e.params)
  return s === k ? msg : s
}

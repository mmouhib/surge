#!/usr/bin/env node
// Validates translation files against English: node tools/check-locale.cjs [fr es el ru it ar]
// Checks: valid JSON, identical key set, identical {placeholders}, complete CLDR plural categories.
const fs = require('fs')
const path = require('path')

const dir = path.join(__dirname, '..', 'src', 'i18n', 'locales')
const en = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8'))
const langs = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(dir).map(f => f.replace('.json', '')).filter(l => l !== 'en')
const phSet = s => [...new Set([...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]))].sort()
const ph = s => phSet(s).join(',')
// a plural form may omit {n} ("Remove torrent?") but must not invent placeholders
const subset = (a, b) => phSet(a).every(x => phSet(b).includes(x))
let failed = false

for (const lang of langs) {
  const errors = []; const warns = []
  let tr
  try { tr = JSON.parse(fs.readFileSync(path.join(dir, `${lang}.json`), 'utf8')) } catch (e) { console.log(`✗ ${lang}: cannot parse — ${e.message}`); failed = true; continue }
  const cats = new Intl.PluralRules(lang).resolvedOptions().pluralCategories
  for (const k of Object.keys(en)) if (!(k in tr)) errors.push(`missing key: ${k}`)
  for (const k of Object.keys(tr)) if (!(k in en)) errors.push(`unknown key: ${k}`)
  for (const [k, ev] of Object.entries(en)) {
    const v = tr[k]
    if (v === undefined) continue
    if (typeof ev === 'object') {
      if (typeof v !== 'object') { errors.push(`${k}: must be a plural object with ${cats.join('/')}`); continue }
      for (const c of cats) if (typeof v[c] !== 'string' || !v[c].trim()) errors.push(`${k}: missing plural form "${c}"`)
      for (const c of Object.keys(v)) {
        if (!cats.includes(c)) errors.push(`${k}: "${c}" is not a plural category of ${lang}`)
        else if (typeof v[c] === 'string' && !subset(v[c], ev.other)) errors.push(`${k}.${c}: unknown placeholder in {${ph(v[c])}} (English uses {${ph(ev.other)}})`)
      }
    } else {
      if (typeof v !== 'string' || !v.trim()) { errors.push(`${k}: empty or not a string`); continue }
      if (ph(v) !== ph(ev)) errors.push(`${k}: placeholders {${ph(v)}} ≠ English {${ph(ev)}}`)
      if (v === ev && ev.length >= 14 && /\s/.test(ev)) warns.push(`${k}: identical to English`)
    }
  }
  console.log(`${errors.length ? '✗' : '✓'} ${lang}: ${Object.keys(tr).length}/${Object.keys(en).length} keys, plural forms: ${cats.join('/')}${warns.length ? `, ${warns.length} identical-to-English warning(s)` : ''}`)
  errors.slice(0, 40).forEach(e => console.log('   ' + e))
  if (errors.length > 40) console.log(`   … and ${errors.length - 40} more`)
  warns.slice(0, 5).forEach(w => console.log('   (warn) ' + w))
  if (errors.length) failed = true
}
process.exit(failed ? 1 : 0)

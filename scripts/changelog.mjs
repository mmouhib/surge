#!/usr/bin/env node
// Generates release notes (Markdown) from git history. No dependencies.
//   node scripts/changelog.mjs --version 1.0.7 [--from v1.0.6] [--to HEAD] [--repo owner/name]
// With no --from, the most recent v* tag reachable from --to is used (or the whole history on the first release).
// Understands Conventional Commits (feat:, fix:(scope), feat!:) and falls back to the leading verb of plain commits.
import { execFileSync } from 'node:child_process'

const arg = (name, def = '') => {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : def
}
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim()

const to = arg('to', 'HEAD')
const version = arg('version', 'unreleased')
const repo = arg('repo', process.env.GITHUB_REPOSITORY || '')
let from = arg('from')
if (!from) {
  try { from = git('describe', '--tags', '--abbrev=0', '--match', 'v*', to) } catch { from = '' }
}

const SECTIONS = [
  ['breaking', '⚠️ Breaking changes'],
  ['feat', '✨ Features'],
  ['fix', '🐛 Bug fixes'],
  ['perf', '⚡ Performance'],
  ['refactor', '♻️ Refactoring'],
  ['docs', '📝 Documentation'],
  ['build', '📦 Build & CI'],
  ['test', '✅ Tests'],
  ['chore', '🧹 Maintenance'],
  ['other', '🔧 Other changes']
]
const TYPE_ALIAS = { feature: 'feat', features: 'feat', bugfix: 'fix', ci: 'build', style: 'chore', revert: 'chore', i18n: 'feat', deps: 'build' }
const VERB_TYPE = [
  [/^(add|implement|introduce|support|create|enable|allow)\b/i, 'feat'],
  [/^(fix|resolve|correct|repair|prevent|handle)\b/i, 'fix'],
  [/^(improve|speed|optimi[sz]e|reduce|faster)\b/i, 'perf'],
  [/^(refactor|simplify|rename|restructure|clean)\b/i, 'refactor'],
  [/^(doc|document|readme)/i, 'docs'],
  [/^(bump|upgrade|update dep|ci\b|build|package|release)/i, 'build'],
  [/^(test)/i, 'test'],
  [/^(chore|tidy|format|lint)/i, 'chore']
]

const range = from ? `${from}..${to}` : to
const raw = git('log', range, '--no-merges', '--pretty=format:%H%x1f%h%x1f%s%x1f%b%x1e')
const commits = raw ? raw.split('\x1e').map(s => s.trim()).filter(Boolean).map(rec => {
  const [hash, short, subject, body = ''] = rec.split('\x1f')
  return { hash, short, subject: subject.trim(), body }
}) : []

const groups = Object.fromEntries(SECTIONS.map(([k]) => [k, []]))
let skipped = 0
for (const c of commits) {
  if (/\[(skip changelog|skip ci)\]/i.test(c.subject + c.body) || /^chore\(release\)/i.test(c.subject)) { skipped++; continue }
  const m = /^(\w+)(?:\(([^)]+)\))?(!)?:\s+(.+)$/.exec(c.subject)
  let type; let scope = ''; let text = c.subject; let breaking = false
  if (m) {
    type = TYPE_ALIAS[m[1].toLowerCase()] || m[1].toLowerCase(); scope = m[2] || ''; breaking = !!m[3]; text = m[4]
    if (!groups[type] || type === 'breaking' || type === 'other') type = 'other'
  } else {
    type = (VERB_TYPE.find(([re]) => re.test(c.subject)) || [, 'other'])[1]
  }
  if (/^BREAKING[ -]CHANGE:/m.test(c.body)) breaking = true
  text = text.charAt(0).toUpperCase() + text.slice(1)

  // detail bullets from the commit body ("- item", with wrapped continuation lines)
  const bullets = []
  for (const line of c.body.split('\n')) {
    if (/^\s*[-*]\s+/.test(line)) bullets.push(line.replace(/^\s*[-*]\s+/, '').trim())
    else if (/^\s{2,}\S/.test(line) && bullets.length) bullets[bullets.length - 1] += ' ' + line.trim()
  }
  const link = repo ? `[\`${c.short}\`](https://github.com/${repo}/commit/${c.hash})` : `\`${c.short}\``
  let md = `- ${scope ? `**${scope}:** ` : ''}${text} (${link})`
  for (const b of bullets.slice(0, 10)) md += `\n  - ${b.length > 240 ? b.slice(0, 237) + '…' : b}`
  if (bullets.length > 10) md += `\n  - …and ${bullets.length - 10} more`
  groups[breaking ? 'breaking' : type].push(md)
}

const date = new Date().toISOString().slice(0, 10)
const out = [`## Surge ${version} — ${date}`, '']
let any = false
for (const [key, title] of SECTIONS) {
  if (!groups[key].length) continue
  any = true
  out.push(`### ${title}`, '', ...groups[key], '')
}
if (!any) out.push('_No user-facing changes in this release._', '')

out.push('### Downloads', '',
  `- **Windows (x64):** \`Surge-Setup-${version}-win-x64.exe\``,
  `- **Debian / Ubuntu (x64):** \`surge-torrent_${version}_amd64.deb\` — install with \`sudo apt install ./surge-torrent_${version}_amd64.deb\``,
  '- `SHA256SUMS.txt` lists a checksum for every file.', '')
if (repo && from) out.push(`**Full changelog:** https://github.com/${repo}/compare/${from}...v${version}`, '')
else if (repo) out.push(`**Full changelog:** https://github.com/${repo}/commits/v${version}`, '')
process.stdout.write(out.join('\n'))
if (skipped) process.stderr.write(`(${skipped} commit(s) skipped)\n`)

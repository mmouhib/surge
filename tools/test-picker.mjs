// Property test: the fast picker must agree with a straightforward reference on thousands of random torrent states.
//   node tools/test-picker.mjs
import { EventEmitter } from 'node:events'
import assert from 'node:assert/strict'
import RarityMap from 'webtorrent/lib/rarity-map.js'
import { rarestEligible, installFastPicker } from '../server/picker.js'

// small deterministic PRNG so failures are reproducible
let seed = 0x5eed
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
const int = n => (rnd() * n) | 0

// Reference: the set of valid answers = eligible pieces (not had, passing the filter) with minimum availability
const validAnswers = (n, av, haveSet, filter) => {
  const eligible = []
  for (let i = 0; i < n; i++) if (!haveSet.has(i) && (!filter || filter(i))) eligible.push(i)
  if (!eligible.length) return []
  const min = Math.min(...eligible.map(i => av[i]))
  return eligible.filter(i => av[i] === min)
}

let cases = 0
for (let round = 0; round < 3000; round++) {
  const n = 1 + int(300)
  const av = Array.from({ length: n }, () => int(6))
  const haveSet = new Set(); for (let i = 0; i < n; i++) if (rnd() < rnd()) haveSet.add(i)
  const allowed = new Set(); for (let i = 0; i < n; i++) if (rnd() < 0.7) allowed.add(i)
  const filter = rnd() < 0.8 ? i => allowed.has(i) : undefined
  const expected = validAnswers(n, av, haveSet, filter)
  const got = rarestEligible(n, av, { get: i => haveSet.has(i) }, filter, rnd)
  if (expected.length === 0) assert.equal(got, -1, `round ${round}: expected -1`)
  else assert.ok(expected.includes(got), `round ${round}: ${got} is not a rarest eligible piece (${expected.join(',')})`)
  cases++
}

// every tied candidate should be reachable (random tie-breaking is kept)
{
  const seen = new Set()
  for (let k = 0; k < 400; k++) seen.add(rarestEligible(5, [1, 1, 1, 1, 1], { get: i => i === 2 }, undefined, rnd))
  assert.deepEqual([...seen].sort(), [0, 1, 3, 4], 'ties must be broken across all candidates, never returning a piece we have')
}

// integration with the real RarityMap class and a stand-in torrent
{
  const torrent = new EventEmitter()
  torrent.pieces = new Array(64).fill(null)
  torrent.wires = []
  const have = new Set([0, 1, 2, 3])
  torrent.bitfield = { get: i => have.has(i) }
  torrent._rarityMap = new RarityMap(torrent)
  assert.equal(installFastPicker(torrent), true, 'installs on a fresh rarity map')
  assert.equal(installFastPicker(torrent), false, 'installing twice is a no-op')
  for (let k = 0; k < 200; k++) {
    const p = torrent._rarityMap.getRarestPiece(i => i < 8)
    assert.ok(p >= 4 && p < 8, `picked ${p}: must be an un-had piece inside the filter`)
  }
  assert.equal(torrent._rarityMap.getRarestPiece(i => i < 4), -1, 'nothing eligible → -1')
  torrent.bitfield = undefined // before metadata/bitfield exists it must fall back to stock behaviour, not crash
  assert.ok(Number.isInteger(torrent._rarityMap.getRarestPiece(i => i < 8)))
}

console.log(`✓ picker: ${cases} random states + tie-breaking + real RarityMap integration`)

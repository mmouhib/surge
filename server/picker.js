// Faster rarest-first piece picker for WebTorrent.
//
// Stock `RarityMap#getRarestPiece` scans every piece and does NOT skip pieces we already have. The request loop then
// asks `_request()` about each such piece (rejected), marks it "tried" and scans everything again, so the cost per request
// grows with every piece finished. On a 256 KB-piece torrent that made the picker ~84% of total transfer time.
//
// This picker returns exactly what the stock one would, minus pieces that are already verified (those can never be
// requested anyway): the rarest piece that passes `filter`, ties broken at random.

/** Pure core, so it can be tested without a torrent. `have.get(i)` is true for verified pieces. */
export function rarestEligible (numPieces, availability, have, filter, random = Math.random) {
  let min = Infinity
  let candidates = []
  for (let i = 0; i < numPieces; i++) {
    if (have.get(i)) continue
    if (filter && !filter(i)) continue
    const a = availability[i]
    if (a < min) {
      min = a
      candidates = [i]
    } else if (a === min) {
      candidates.push(i)
    }
  }
  return candidates.length ? candidates[(random() * candidates.length) | 0] : -1
}

/** Replace the picker on one torrent's rarity map (per instance: no deep imports, no global monkey-patching). */
export function installFastPicker (torrent) {
  const map = torrent?._rarityMap
  if (!map || map.__surgeFastPicker || typeof map.getRarestPiece !== 'function') return false
  const stock = map.getRarestPiece
  map.__surgeFastPicker = true
  map.getRarestPiece = function (filter) {
    const have = torrent.bitfield
    if (!have) return stock.call(this, filter) // metadata not ready yet: behave like stock
    return rarestEligible(this._numPieces, this._pieces, have, filter)
  }
  return true
}

/* Preview and commit use the same scan. Only the preview's transient state is cloned. */
;(() => {
  const maxTiles = 350
  function plan(state, kind, start, end, personId, commit = false) {
    const x0 = Math.min(start.x, end.x),
      y0 = Math.min(start.y, end.y)
    const x1 = Math.max(start.x, end.x),
      y1 = Math.max(start.y, end.y)
    const w = x1 - x0 + 1,
      h = y1 - y0 + 1
    const result = { w, h, marks: [], cost: {}, issue: null }
    if (w * h > maxTiles) {
      result.issue = 'Mark a smaller area, up to ' + maxTiles + ' tiles.'
      return result
    }
    const s = commit ? state : JSON.parse(JSON.stringify(state))
    let pending = []
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) pending.push({ x, y })
    // Marks along the near edge may unlock a route to trees that were scanned first.
    while (pending.length) {
      const retry = []
      for (const tile of pending) {
        const err = Sim.order(s, kind, tile.x, tile.y, personId)
        if (!err) result.marks.push(tile)
        else if (kind === 'gather' && err === 'No route here') retry.push(tile)
        else result.issue = err
      }
      if (retry.length === pending.length) {
        result.issue = 'No route here'
        break
      }
      pending = retry
    }
    for (let [r, n] of Object.entries(Sim.costs[kind] || {})) result.cost[r] = n * result.marks.length
    if (result.marks.length) result.issue = null
    return result
  }
  globalThis.Orders = { plan }
})()

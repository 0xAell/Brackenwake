/* First Light opens a river economy. The first shipment to each town shares a technique. */
;(() => {
  const partners = [
    {
      town: 'Slate Reach',
      send: { wood: 22, food: 8 },
      receive: { stone: 16 },
      lesson: 'Paving · travel twice as fast on paths',
    },
    {
      town: 'Hazel Quay',
      send: { food: 28, herbs: 3 },
      receive: { wood: 24 },
      lesson: 'Preserving · storehouses protect 40 food each',
    },
    {
      town: 'Willow Bank',
      send: { stone: 18, wood: 14 },
      receive: { herbs: 6, food: 12 },
      lesson: 'Irrigation · crops grow 25% faster',
    },
  ]
  const linked = (s, i) => !!s.river?.routes[i]
  const count = (s) => partners.filter((_, i) => linked(s, i)).length
  function check(s, i) {
    if (!s.endless || s.outcome || s.event || !partners[i]) return 'Trade opens after First Light.'
    if (s.river?.lastDay === s.day) return 'The boat returns tomorrow.'
    if (!s.world.cells.some((c) => c.obj === 'beacon')) return 'Rebuild the beacon to guide the boat.'
    for (const [r, n] of Object.entries(partners[i].send))
      if (s.resources[r] < n) return 'Need ' + (n - s.resources[r]) + ' more ' + r + '.'
    return null
  }
  function deliver(s, i) {
    const error = check(s, i)
    if (error) return error
    const p = partners[i],
      first = !linked(s, i)
    s.river ??= { routes: [0, 0, 0], lastDay: null }
    for (const [r, n] of Object.entries(p.send)) s.resources[r] -= n
    for (const [r, n] of Object.entries(p.receive)) s.resources[r] += n
    s.river.routes[i]++
    s.river.lastDay = s.day
    s.log.unshift({
      day: s.day,
      hour: s.hour,
      text: 'A shipment for ' + p.town + ' left the landing.' + (first ? ' Learned ' + p.lesson + '.' : ''),
    })
    s.log.length = Math.min(60, s.log.length)
    return null
  }
  globalThis.River = { partners, linked, count, check, deliver }
})()

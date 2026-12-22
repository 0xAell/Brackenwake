/* Brackenwake • map controls, settlement panels, and the local save slots. */
;(() => {
  'use strict'
  const $ = (id) => document.getElementById(id),
    map = $('valley')
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
  const keys = new Set(),
    pointers = new Map()
  const pad = (v) => String(v).padStart(2, '0')
  const clock = (h) => pad(Math.floor(h)) + ':' + pad(Math.floor((h % 1) * 60 + 1e-6))
  const cap = (t) => t[0].toUpperCase() + t.slice(1)
  const escape = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt() + ';')
  const glyph = {
    plus: 'M5 12h14M12 5v14',
    minus: 'M5 12h14',
    home: 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6',
    close: 'M5 5l14 14M19 5 5 19',
    down: 'M6 9l6 6 6-6',
    up: 'M6 15l6-6 6 6',
    volume: 'M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 010 8M19 5a10 10 0 010 14',
    mute: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6M22 9l-6 6',
    sun: 'M12 1v2M12 21v2M1 12h2m18 0h2M4 4l1.6 1.6M18.4 18.4 20 20M20 4l-1.6 1.6M5.6 18.4 4 20',
    moon: 'M21 14a9 9 0 01-11-11 9.5 9.5 0 1011 11z',
    rain: 'M6 14A4 4 0 016 6a6 6 0 0111 1 3.5 3.5 0 011 7zM8 17l-2 4m7-4-2 4m7-4-2 4',
    fog: 'M5 6h14M2 10h14M8 14h14M4 18h14',
    flag: 'M5 21V3m0 1c4-4 9 3 15 0l-2 5 2 4c-6 3-11-4-15 0',
    star: 'M12 2l3 6.5 7 .9-5.2 5 .2 7.1-5-3-5.8 3.2 1-7.3L2 9.5l7-1z',
  }
  function svg(k) {
    let shape = k === 'sun' ? '<circle cx="12" cy="12" r="5.6" fill="currentColor" stroke="none"/>' : ''
    return (
      '<svg class="line" aria-hidden="true" viewBox="0 0 24 24">' +
      shape +
      '<path d="' +
      glyph[k] +
      '"/></svg>'
    )
  }
  const image = (k, cl = '') => '<img alt="" draggable="false" class="' + cl + '" src="' + asset(k) + '">'
  const names = {
    tree: 'Timber tree',
    rock: 'Stone outcrop',
    berry: 'Berry bush',
    herb: 'Wild lavender',
    fire: 'Campfire',
    cabin: 'Cabin',
    stock: 'Storehouse',
    farm: 'Farm plot',
    tent: 'Tent',
    path: 'Path',
    wall: 'Stone wall',
    beacon: 'Beacon',
    water: 'River water',
    grass: 'Meadow',
    dirt: 'Dirt trail',
    sand: 'Riverbank',
    bridge: 'Footbridge',
    gather: 'Gather',
    remove: 'Remove',
    sow: 'Sow seeds',
    harvest: 'Harvest',
    move: 'Move',
  }
  const resource = { wood: 'Wood', stone: 'Stone', food: 'Food', herbs: 'Herbs' }
  const icons = {
    wood: 'wood',
    food: 'food',
    stone: 'stoneicon',
    herbs: 'herbs',
    tree: 'pine',
    rock: 'stone',
    berry: 'bush',
    herb: 'herb',
    path: 'stoneicon',
    wall: 'stone',
    remove: 'remove',
    move: 'flag',
    sow: 'farm',
    harvest: 'crop',
  }
  const info = {
    tree: 'Provides 6 wood. A new tree can sprout here after four days.',
    rock: 'Quarry this outcrop for 5 stone. Stone deposits are finite.',
    berry: 'Gather 4 food. Berries grow back on open ground.',
    herb: 'Gather 3 herbs for medicine and the beacon.',
    fire: 'Keeps spirits up and makes meals more filling for everyone.',
    tent: 'Shelters one settler. Leave space below the entrance.',
    cabin: 'Shelters two settlers. Leave space below the entrance.',
    stock: 'Protects 24 food from spoilage at dawn. Settlers can eat here.',
    farm: 'Settlers sow and harvest automatically. Rain helps the crops grow.',
    path: 'Settlers walk 50% faster on paved paths.',
    wall: 'Blocks movement. Leave an opening so people can get through.',
    beacon: 'Guides the boats home. Complete First Light between 19:00 and 06:00 to signal the fleet.',
    grass: 'Open ground for buildings, farms and paths.',
    sand: 'Dry enough for building, too sandy for crops.',
    bridge: 'Carries settlers across the water.',
    water: 'Find a bridge to reach the opposite shore.',
    dirt: 'Open land. Pave a path to speed up travel.',
  }
  const stockNotes = {
    wood: 'Gather trees for building timber.',
    stone: 'Quarry outcrops for construction.',
    food: 'Feeds settlers. Build storehouses to prevent spoilage.',
    herbs: 'Used for healing and lighting the beacon.',
  }
  const tools = [
    ['inspect', 'Inspect', 'select', 'Select a settler or inspect a tile'],
    ['gather', 'Gather', 'gather', 'Mark trees, rocks, berries and herbs'],
    ['build', 'Build', 'build', 'Choose a structure'],
    ['farm', 'Farm', 'farm', 'Mark farm plots for automatic planting'],
    ['remove', 'Remove', 'remove', 'Dismantle a structure for half its cost'],
    ['orders', 'Orders', 'flag', 'Prioritize or cancel work'],
    ['journal', 'Journal', 'book', 'View events and the colony guide'],
  ]
  const buildings = ['cabin', 'tent', 'stock', 'fire', 'wall', 'path', 'farm', 'beacon']
  const goods = (obj) =>
    Object.entries(obj)
      .map(([r, n]) => n + ' ' + r)
      .join(' · ')
  const cost = (k) => goods(Sim.costs[k] || {})
  const describe = (k) => {
    if (k === 'stock' && River.linked(s, 1)) return info[k].replace('24', '40')
    if (k === 'path' && River.linked(s, 0)) return info[k].replace('50%', '100%')
    return info[k] || ''
  }
  const action = (key, text, cls = 'btn', tip = '') =>
    '<button type="button" class="' +
    cls +
    '" data-action="' +
    key +
    '"' +
    (tip ? ' aria-label="' + escape(tip) + '" data-tip="' + escape(tip) + '"' : '') +
    '>' +
    text +
    '</button>'
  const heading = (title, key = 'back') =>
    '<div class="heading"><h2>' +
    escape(title) +
    '</h2>' +
    action(key, svg('close'), 'close', 'Close') +
    '</div>'
  const meter = (v) =>
    '<span class="meter"><i style="width:' +
    Math.round(v) +
    '%;background:' +
    (v < 25 ? '#e17b5d' : v < 50 ? '#dfb564' : '#9dca83') +
    '"></i></span>'
  const bar = (k, v) =>
    '<div class="stat"><div class="row"><span>' +
    cap(k) +
    '</span><small>' +
    Math.round(v) +
    '%</small></div>' +
    meter(v) +
    '</div>'
  const div = '<div class="divider"></div>'
  const portrait = (p) =>
    '<div class="portrait c' + p.id + '">' + image('p' + p.name.toLowerCase()) + '</div>'
  const AUTO = 'brackenwake.v1.auto',
    MANUAL = 'brackenwake.v1.checkpoint'
  const ui = {
    speed: 1,
    prior: 1,
    sound: false,
    person: null,
    cell: null,
    tool: 'inspect',
    panel: null,
    sub: false,
    fold: innerWidth <= 590,
    modal: null,
    over: null,
    drag: null,
    issue: null,
  }
  let s,
    view,
    relationships = false,
    last = 0,
    lastHud = -1,
    lastSave = -1,
    elapsed = 0,
    pinch = null,
    toastTimer = 0,
    loaded = false
  const paused = () => !ui.speed || !!ui.modal || document.hidden || s.event || s.outcome
  const selected = () => s.people.find((p) => p.id === ui.person)
  const shortStatus = (v) =>
    ({
      'Looking for work': 'Available',
      'Taking a stroll': 'Walking',
      'Building stock': 'Building store',
      'Building beacon': 'Raising beacon',
      'Building cabin': 'Building',
      'Building tent': 'Building',
      'Heading to supper': 'To supper',
      'Heading to bed': 'To bed',
      'Sleeping outside': 'Camping',
      'Gathering herbs': 'Gathering',
      'Quarrying stone': 'Quarrying',
      'Picking berries': 'Picking',
      'Chopping wood': 'Chopping',
      'Laying a path': 'Paving',
    })[v] || v
  function quiet(value) {
    ui.quiet = value
    $('game').classList.toggle('quiet', value)
    ui.over = null
    if (value) message('Press H or tap to return', 1900)
  }
  const cell = (x, y) =>
    Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < s.world.w && y < s.world.h
      ? s.world.cells[x + y * s.world.w]
      : null
  function message(text, ms = 2400) {
    $('toast').textContent = text
    $('toast').hidden = false
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => ($('toast').hidden = true), ms)
  }
  function save(slot = AUTO) {
    if (!loaded) return false
    try {
      const data = { version: 1, state: s, camera: [view.cx, view.cy, view.zoom] }
      localStorage.setItem(slot, JSON.stringify(data))
      return true
    } catch {
      return false
    }
  }
  function read(slot) {
    try {
      const v = JSON.parse(localStorage.getItem(slot))
      if (
        v?.version === 1 &&
        v.state.world.w === 76 &&
        v.state.world.cells.length === 4256 &&
        Array.isArray(v.state.people)
      )
        return v
    } catch {}
    return null
  }
  function start(saved, seed = 171, scenario = 'camp') {
    loaded = false
    relationships = false
    s = saved?.state || Sim.create(Valley.create(seed, scenario))
    view = new Render.Scene(map, $('mini'), s.world)
    if (saved?.camera) {
      let [x, y, z] = saved.camera
      view.zoom = z
      view.focus(x, y)
    }
    Object.assign(ui, {
      speed: 1,
      prior: 1,
      quiet: false,
      follow: false,
      person: null,
      cell: null,
      tool: 'inspect',
      panel: null,
      sub: false,
      modal: null,
      over: null,
      drag: null,
    })
    keys.clear()
    pointers.clear()
    last = performance.now()
    elapsed = 0
    $('game').classList.remove('quiet')
    loaded = true
    $('modal').hidden = true
    $('toast').hidden = true
    hud()
    checkEvent()
    view.draw(s, ui, 0)
    $('boot').hidden = true
  }
  // Keep a pressed button alive while job progress and needs refresh behind it.
  let heldPanel = null
  document.addEventListener(
    'pointerdown',
    (e) => {
      heldPanel = e.target.closest('button')?.closest('#panel,#roster,#sub')?.id
    },
    true,
  )
  for (const type of ['pointerup', 'pointercancel', 'blur'])
    window.addEventListener(
      type,
      () => {
        heldPanel = null
      },
      true,
    )
  function set(id, html) {
    const el = $(id)
    if (heldPanel && id === heldPanel) return
    if (el._cache !== html) {
      let pos = el.scrollTop
      el.innerHTML = html
      el._cache = html
      el.scrollTop = pos
    }
  }
  function setup() {
    set(
      'resources',
      Object.keys(resource)
        .map(
          (k) =>
            '<div class="resource" data-tip="' +
            resource[k] +
            ' · ' +
            stockNotes[k] +
            '">' +
            image(icons[k]) +
            '<span id="r-' +
            k +
            '"></span></div>',
        )
        .join(''),
    )
    set(
      'dock',
      tools
        .map(
          ([key, label, img, desc], i) =>
            (i === 5 ? '<i></i>' : '') +
            action(
              'tool:' + key,
              '<kbd>' +
                (i + 1) +
                '</kbd>' +
                image(img) +
                label +
                (key === 'orders' ? '<b id="counter" hidden></b>' : ''),
              'command',
              label + ' · ' + desc,
            ),
        )
        .join(''),
    )
    set(
      'lens',
      action('in', svg('plus'), '', 'Zoom in  ·  +') +
        action('home', svg('home'), '', 'Return to camp  ·  Home') +
        action('out', svg('minus'), '', 'Zoom out  ·  −'),
    )
    set(
      'speeds',
      [0, 1, 3, 6]
        .map((v, i) => {
          const path = !i
            ? 'M5 5h5v14H5zM14 5h5v14h-5z'
            : i === 1
              ? 'M6 4l13 8-13 8z'
              : i === 2
                ? 'M2 5l10 7-10 7zM12 5l10 7-10 7z'
                : 'M1 5l7 7-7 7zM8.5 5l7 7-7 7zM16 5l7 7-7 7z'
          return action(
            'speed:' + v,
            '<svg viewBox="0 0 24 24"><path d="' + path + '"/></svg>',
            '',
            v ? v + '× speed' : 'Pause  ·  Space',
          )
        })
        .join(''),
    )
  }
  function hud() {
    if (ui.person !== null && !selected()) clear()
    for (const [k, v] of Object.entries(s.resources)) {
      $('r-' + k).textContent = v
      $('r-' + k).parentNode.classList.toggle('low', k === 'food' && v < 6)
    }
    const phase = s.hour >= 19 || s.hour < 6 ? 'moon' : 'sun'
    const weather = s.weather === 'Clear' ? phase : s.weather === 'Fog' ? 'fog' : 'rain'
    set('clock', svg(weather) + '<span>Day ' + s.day + '</span><i>·</i><time>' + clock(s.hour) + '</time>')
    $('clock').dataset.tip = s.weather + ' skies · ' + (phase === 'moon' ? 'Night' : 'Daylight')
    $('audio').dataset.tip = ui.sound ? 'Mute ambience  ·  M' : 'Enable ambience  ·  M'
    $('audio').setAttribute('aria-label', $('audio').dataset.tip)
    set('audio', svg(ui.sound ? 'volume' : 'mute'))
    $('pause').hidden = !!ui.speed || !!ui.modal
    const active = ui.sub
      ? 'build'
      : ['orders', 'journal'].includes(ui.panel)
        ? ui.panel
        : buildings.includes(ui.tool) && ui.tool !== 'farm'
          ? 'build'
          : ui.tool
    for (let el of document.querySelectorAll('#speeds button,#dock button')) {
      const on = [ui.speed ? 'speed:' + ui.speed : 'speed:0', 'tool:' + active].includes(el.dataset.action)
      el.classList.toggle('on', on)
      el.setAttribute('aria-pressed', on)
    }
    $('counter').hidden = !s.jobs.length
    $('counter').textContent = s.jobs.length
    set(
      'roster',
      s.people
        .map((p) =>
          action(
            'person:' + p.id,
            portrait(p) +
              '<div class="person-text"><b>' +
              p.name +
              '</b><small>' +
              escape(shortStatus(p.status)) +
              '</small>' +
              meter(p.mood) +
              '</div>',
            'settler' + (p.id === ui.person ? ' on' : ''),
            p.name + ' · ' + p.role + ' · ' + p.status + ' · Mood ' + Math.round(p.mood) + '%',
          ),
        )
        .join(''),
    )
    const goals = Sim.goals(s)
    const lines = goals
      .map((g, i) => {
        const value = g.text.split(' · ')[1]?.replace(' beds', '')
        return (
          '<li class="' +
          (g.done ? 'done' : '') +
          '">' +
          ['Provide beds', 'Plant crops', 'Store food', value ? 'Signal at night' : 'Build a beacon'][i] +
          (value ? '<span>' + value + '</span>' : '') +
          '</li>'
        )
      })
      .join('')
    set(
      'mission',
      action(
        'fold',
        image('beacon', 'crest') +
          (s.endless ? 'River trade' : 'First Light') +
          '<span class="spacer"></span>' +
          svg(ui.fold ? 'down' : 'up'),
        '',
        'Toggle colony goals',
      ) +
        (ui.fold
          ? ''
          : s.endless
            ? '<p class="small">' +
              (River.count(s) === 3
                ? 'All three towns connected.'
                : River.count(s) + ' of 3 towns connected.') +
              '</p>' +
              action('trade', s.river?.lastDay === s.day ? 'Next boat tomorrow' : 'Trade goods →', 'market')
            : '<ul>' + lines + '</ul>'),
    )
    $('mission').className = 'frame ' + (ui.fold ? 'fold' : 'expanded')
    $('mission').hidden = !!ui.panel
    $('panel').hidden = !ui.panel
    if (ui.panel) panel()
    $('sub').hidden = !ui.sub
    if (ui.sub) {
      set(
        'sub',
        heading('Build', 'subclose') +
          '<div class="tiles">' +
          buildings
            .map((k) => {
              const poor = Object.entries(Sim.costs[k]).some(([r, n]) => s.resources[r] < n)
              return action(
                'build:' + k,
                image(icons[k] || k) +
                  '<b>' +
                  names[k] +
                  '</b><small>' +
                  cost(k).replace('stone', 'st.').replace('herbs', 'herb') +
                  '</small>',
                'tile' + (poor ? ' poor' : '') + (ui.tool === k ? ' on' : ''),
                describe(k) + ' ' + cost(k),
              )
            })
            .join('') +
          '</div>',
      )
    }
    map.classList.toggle('placing', ui.tool !== 'inspect')
    hint()
    view.minimap(s)
    Sound.update(s.hour, s.weather, !!paused())
  }
  function hint() {
    const k = ui.tool,
      el = $('hint')
    el.hidden = k === 'inspect' || ui.sub || !!ui.modal
    if (el.hidden) return
    let text =
      k === 'move'
        ? 'Send ' + (selected()?.name || 'settler') + ' to open ground'
        : k === 'cancel'
          ? 'Cancel orders and recover materials'
          : k === 'gather'
            ? 'Click or drag over trees, rocks, berries or herbs'
            : k === 'remove'
              ? 'Mark structures to dismantle'
              : names[k] + ' · ' + cost(k)
    if (ui.drag?.plan) {
      const plan = ui.drag.plan,
        n = plan.marks.length
      const cost = Object.entries(plan.cost).map(([r, v]) => v + ' ' + r)
      text =
        plan.w +
        ' × ' +
        plan.h +
        '  ·  ' +
        (plan.issue || n + ' order' + (n === 1 ? '' : 's') + (cost.length ? ' · ' + cost.join(' · ') : ''))
    } else if (ui.issue && ui.over && !ui.drag) text = ui.issue
    el.textContent = text + '   ·   Esc to finish'
    el.classList.toggle('warning', !!(ui.issue && ui.over))
  }
  function jobAction(j) {
    return (
      '<div class="actions">' +
      action('priority:' + j.id, j.priority ? 'Normal priority' : 'Prioritize') +
      action('cancel:' + j.id, 'Cancel order') +
      '</div>'
    )
  }
  function jobName(j) {
    return j.kind === 'gather'
      ? 'Gather ' + names[j.target].toLowerCase()
      : j.kind === 'remove'
        ? 'Remove ' + names[j.target].toLowerCase()
        : names[j.kind] || cap(j.kind)
  }
  function panel() {
    const p = selected()
    let out = ''
    if (ui.panel === 'person' && p) {
      const friends = Sim.friends(s, p.id)
      out =
        heading(p.name) +
        '<div class="flex">' +
        portrait(p) +
        '<div><h3>' +
        p.role +
        '</h3><small>' +
        p.trait +
        '</small></div></div><div class="callout">' +
        escape(p.status) +
        '</div>'
      out +=
        '<div class="actions">' +
        action('profile', 'Routine', 'tab' + (relationships ? '' : ' on')) +
        action('friends', 'Friendships', 'tab' + (relationships ? ' on' : '')) +
        '</div>'
      if (relationships) {
        out += '<p class="callout">“' + escape(Sim.thought(s, p.id)) + '”</p>'
        for (const f of friends) {
          const q = s.people.find((q) => q.id === f.id)
          const desc =
            f.bond >= 70
              ? 'Close friend'
              : f.bond >= 30
                ? 'Friend'
                : f.bond >= 5
                  ? 'Companion'
                  : 'Acquaintance'
          out += action(
            'person:' + f.id,
            portrait(q) +
              '<div class="person-text"><div class="row"><b>' +
              escape(f.name) +
              '</b><small>' +
              Math.round(f.bond) +
              ' / 100</small></div><small>' +
              desc +
              '</small><span class="meter"><i style="background:#d4a673;width:' +
              f.bond +
              '%"></i></span></div>',
            'bond',
          )
        }
        out +=
          div +
          '<p class="small">Settlers grow closer when working nearby, sharing meals and gathering at the fire. A friend nearby lifts their mood.</p>'
      } else {
        out +=
          ['health', 'food', 'rest', 'mood'].map((k) => bar(k, p[k])).join('') +
          div +
          '<div class="label">Work preference</div><div class="actions">'
        out +=
          ['auto', 'build', 'gather', 'grow']
            .map((k) => action('pref:' + k, cap(k), 'tab' + (p.preference === k ? ' on' : '')))
            .join('') + '</div>'
        out +=
          '<p class="small" style="margin-top:9px">' +
          Object.entries(p.skills)
            .map(([k, n]) => cap(k) + ' ' + Math.round(n))
            .join(' · ') +
          '</p>'
        const sleep = {
          usual: p.id === 4 ? '21:30–05:00' : '21:30–06:00',
          early: '19:00–03:00',
          late: '00:00–08:00',
          night: '08:00–16:00',
        }
        out +=
          div +
          '<div class="row"><span class="label">Sleep hours</span><small>' +
          sleep[p.shift || 'usual'] +
          '</small></div><div class="actions">'
        out +=
          Object.entries(sleep)
            .map(([k, v]) =>
              action(
                'shift:' + k,
                k === 'night' ? 'Daytime' : cap(k),
                'tab' + ((p.shift || 'usual') === k ? ' on' : ''),
                'Rest ' + v,
              ),
            )
            .join('') + '</div>'
        out +=
          '<div class="actions">' +
          action('focus', 'Locate') +
          action('follow', ui.follow ? 'Unfollow' : 'Follow') +
          action('move', 'Move to…', 'btn main') +
          '</div>'
      }
    } else if (ui.panel === 'cell' && ui.cell && cell(ui.cell.x, ui.cell.y)) {
      let { x, y } = ui.cell,
        c = cell(x, y)
      if (c.obj === 'footprint') {
        x = c.anchor % s.world.w
        y = (c.anchor / s.world.w) | 0
        ui.cell = { x, y }
        c = cell(x, y)
      }
      const i = x + y * s.world.w,
        k = c.obj || c.ground,
        j =
          s.jobs.find((j) => j.kind !== 'move' && j.area.includes(i)) ||
          s.jobs.find((j) => j.area.includes(i))
      out = heading(names[k] || cap(k)) + '<div class="label">Tile ' + x + ', ' + y + '</div>'
      out += '<p style="margin-top:9px">' + describe(k) + '</p>'
      if (k === 'farm') out += bar('growth', (c.growth || 0) * 100)
      if (j) out += div + '<h3>' + jobName(j) + '</h3>' + bar('progress', j.progress * 100) + jobAction(j)
      else if (['tree', 'rock', 'berry', 'herb'].includes(k))
        out += '<div class="actions">' + action('direct:gather', 'Gather', 'btn main') + '</div>'
      else if (Sim.costs[k]) out += '<div class="actions">' + action('direct:remove', 'Dismantle') + '</div>'
      else if (['grass', 'dirt', 'sand'].includes(k))
        out +=
          '<div class="actions">' +
          action('tool:build', 'Build…') +
          (k !== 'sand' ? action('direct:farm', 'Farm · 2 wood', 'btn main') : '') +
          '</div>'
    } else if (ui.panel === 'orders') {
      out = heading('Work orders')
      out += s.jobs.length
        ? '<p class="small">Select a job to find it. Stars mark priority work.</p>'
        : '<p>No work queued. Use Gather to mark a stand of trees or Build to place a project.</p>'
      if (s.jobs.length) out += '<div class="actions">' + action('tool:cancel', 'Cancel by area') + '</div>'
      out += [...s.jobs]
        .sort((a, b) => Number(b.priority) - Number(a.priority))
        .map((j) => {
          const name = s.people.find((p) => p.id === j.worker)?.name || 'Waiting'
          return (
            '<div class="job">' +
            action(
              'locate:' + j.id,
              jobName(j) + '<small>' + name + ' · ' + Math.floor(100 * j.progress) + '%</small>',
              '',
            ) +
            action(
              'priority:' + j.id,
              svg('star'),
              'icon' + (j.priority ? ' on' : ''),
              j.priority ? 'Normal priority' : 'Prioritize',
            ) +
            action('cancel:' + j.id, svg('close'), 'icon', 'Cancel order') +
            '</div>'
          )
        })
        .join('')
    } else if (ui.panel === 'journal') {
      out =
        heading('Colony journal') +
        '<p>Prepare a home for the river fleet. Meet all four goals at night to guide it safely ashore.</p>'
      out +=
        '<div class="actions">' +
        action('guide', 'Field guide & controls') +
        '</div>' +
        s.log
          .map(
            (e) =>
              '<div class="entry"><small>Day ' +
              e.day +
              ' · ' +
              clock(e.hour) +
              '</small>' +
              escape(e.text) +
              '</div>',
          )
          .join('')
    } else {
      ui.panel = null
      $('panel').hidden = true
      return
    }
    set('panel', out)
  }
  function modal(type) {
    if (type && ui.quiet) quiet(false)
    ui.modal = type
    keys.clear()
    $('tip').hidden = true
    $('modal').hidden = !type
    if (!type) return
    let html = ''
    if (type === 'menu') {
      const checkpoint = read(MANUAL)
      html =
        heading('Brackenwake', 'resume') +
        '<p>Day ' +
        s.day +
        ' · ' +
        clock(s.hour) +
        ' · ' +
        s.people.length +
        ' settlers · ' +
        (s.world.scenario === 'marooned' ? 'Marooned' : 'River camp') +
        ' ' +
        s.world.seed +
        '</p>'
      html +=
        '<div class="actions">' +
        action('resume', 'Resume', 'btn main') +
        action('save', 'Save checkpoint') +
        (checkpoint
          ? action(
              'load',
              'Load checkpoint · Day ' + checkpoint.state.day + ' at ' + clock(checkpoint.state.hour),
            )
          : '') +
        action('guide', 'Field guide & controls') +
        action('quiet', 'Hide interface · H') +
        action('new', 'New colony…') +
        '</div>'
      html +=
        '<p class="callout">' +
        (save()
          ? 'Autosaved in this browser. Your checkpoint stays separate.'
          : 'Browser storage unavailable. Your progress lasts until this window closes.') +
        '</p>'
    } else if (type === 'trade') {
      const shipped = s.river?.lastDay === s.day
      html =
        heading('River trade', 'resume') +
        '<p>' +
        (shipped
          ? 'The boat has left. The next arrives tomorrow.'
          : 'Send one shipment per day. The first exchange with each town unlocks a permanent benefit.') +
        '</p>'
      html += River.partners
        .map((p, i) => {
          const issue = River.check(s, i),
            learned = River.linked(s, i)
          return (
            '<button class="choice" data-action="deliver:' +
            i +
            '" ' +
            (issue ? 'disabled' : '') +
            '><b>' +
            p.town +
            (learned ? ' ✓' : '') +
            '</b><span>' +
            goods(p.send) +
            ' → ' +
            goods(p.receive) +
            '</span><small>' +
            p.lesson +
            '</small>' +
            (issue && !shipped ? '<small class="warning">' + issue + '</small>' : '') +
            '</button>'
          )
        })
        .join('')
      html +=
        '<p class="callout">Keep enough food for your settlers. Once traded, cargo cannot be recalled.</p>'
    } else if (type === 'guide') {
      html =
        heading('Field guide', 'resume') +
        '<p><b>First Light</b> &nbsp; Build a cabin for two more beds and add two farm plots. Gather trees, rocks and berries. Keep 24 food and 8 plots planted, then signal the boats with a beacon between 19:00 and 06:00.</p>' +
        div
      html +=
        '<p><b>Work</b> &nbsp; Drag across resources with Gather. Build reserves materials immediately. Orders lets you set priorities or cancel plans for a refund. Settlers eat, rest and replant on their own.</p>' +
        div
      html +=
        '<p><b>Map</b> &nbsp; Drag to pan. Scroll or pinch to zoom. Select a portrait to change work preferences. Right-click the map with a settler selected to send them there.</p>' +
        div
      html +=
        '<p class="small">Space pauses · 1–7 select commands · WASD pans · Home recenters · H hides the interface · M toggles sound · Esc cancels a tool or opens the menu.</p>'
      html += '<div class="actions">' + action('resume', 'Back to camp', 'btn main') + '</div>'
    } else if (type === 'new') {
      const seed = Math.floor(Math.random() * 999999)
      html =
        heading('New colony', 'menu') +
        '<p>Starting a valley replaces the autosave. Your checkpoint stays available.</p>'
      html +=
        '<label class="seed row">Map seed <input id="seed" required type="number" min="0" max="999999" value="' +
        seed +
        '"></label>'
      html +=
        action(
          'reset:camp',
          '<b>River camp</b><small>Start with beds, a storehouse, crops and supplies.</small>',
          'choice',
        ) +
        action(
          'reset:marooned',
          '<b>Marooned</b><small>Only a fire and six meals survived the crossing. Gather every material and plant your first field.</small>',
          'choice',
        )
    } else if (type === 'load') {
      html =
        heading('Load checkpoint?', 'menu') +
        '<p>This replaces the current autosave. Your manual checkpoint stays available.</p><div class="actions">' +
        action('menu', 'Back') +
        action('restore', 'Load checkpoint', 'btn main') +
        '</div>'
    } else if (type === 'event') {
      const e = s.event
      html =
        image(e.kind === 'arrival' ? 'prowan' : e.kind === 'garden' ? 'farm' : 'bag', 'hero') +
        '<h2>' +
        escape(e.title) +
        '</h2><p style="margin:12px 0 17px">' +
        escape(e.text) +
        '</p>'
      html += e.choices
        .map((ch, i) =>
          action(
            'choose:' + i,
            '<b>' + escape(ch.label) + '</b><small>' + escape(ch.detail) + '</small>',
            'choice',
          ),
        )
        .join('')
    } else if (type === 'won') {
      html =
        image('beacon', 'hero') +
        '<h2>The first boat turns</h2><p style="margin-top:10px">The pilot has seen your signal. On day ' +
        s.day +
        ', Brackenwake becomes a port of call. Your ' +
        s.people.length +
        ' settlers have a home on the river.</p><div class="actions">' +
        action('keep', 'Continue with river trade', 'btn main') +
        action('reset', 'Start again') +
        '</div>'
    } else if (type === 'lost') {
      html =
        '<h2>A quiet valley</h2><p>The last settler was lost on day ' +
        s.day +
        '. Gather berries for quick meals and keep a path open to growing crops.</p><div class="actions">' +
        (read(MANUAL) ? action('restore', 'Load checkpoint') : '') +
        action('reset', 'Start again', 'btn main') +
        '</div>'
    }
    set(
      'modal',
      '<section class="dialog frame" role="dialog" aria-modal="true" aria-label="Colony">' +
        html +
        '</section>',
    )
    $('modal').querySelector('button')?.focus({ preventScroll: true })
  }
  function checkEvent() {
    if (s.event || s.outcome) {
      const k = s.outcome || 'event'
      if (ui.modal !== k) {
        cancelDrag()
        modal(k)
        save()
        Sound.play(k === 'won' ? 'win' : 'event')
      }
    }
  }
  function speed(v) {
    if (v > 0) ui.prior = v
    ui.speed = v
  }
  function clear() {
    relationships = false
    $('panel').scrollTop = 0
    Object.assign(ui, {
      sub: false,
      over: null,
      issue: null,
      follow: false,
      person: null,
      cell: null,
      panel: null,
      tool: 'inspect',
    })
    cancelDrag()
  }
  function back() {
    if (s.event || s.outcome) return
    if (ui.quiet) {
      quiet(false)
      return
    }
    if (ui.modal) modal(null)
    else if (ui.panel || ui.sub || ui.tool !== 'inspect' || ui.person !== null) clear()
    else modal('menu')
  }
  function tool(k) {
    const same = k === 'build' ? ui.sub : ui.panel === k
    clear()
    if (same) return
    if (k === 'build') ui.sub = true
    else if (k === 'orders' || k === 'journal') ui.panel = k
    else ui.tool = k
  }
  function inspect(pos) {
    clear()
    if (pos.person) {
      ui.person = pos.person
      ui.panel = 'person'
      return
    }
    let { x, y } = pos,
      c = cell(x, y)
    if (!c) return
    if (c.obj === 'footprint') {
      x = c.anchor % s.world.w
      y = (c.anchor / s.world.w) | 0
    }
    ui.cell = { x, y }
    ui.panel = 'cell'
  }
  function report(issue) {
    if (issue) {
      message(issue)
      Sound.play('error')
      return false
    }
    Sound.play('place')
    return true
  }
  function command(full) {
    if (!loaded) return
    const [k, id] = full.split(':')
    $('tip').hidden = true
    if (k !== 'audio') Sound.play('click')
    switch (k) {
      case 'speed':
        speed(+id)
        break
      case 'pause':
        speed(ui.speed ? 0 : ui.prior)
        break
      case 'in':
      case 'out':
        view.magnify(k === 'in' ? 1.19 : 1 / 1.19)
        break
      case 'home':
        ui.follow = false
        view.home()
        break
      case 'fold':
        ui.fold = !ui.fold
        break
      case 'audio':
        ui.sound = !ui.sound
        Sound.enable(ui.sound)
        Sound.play('click')
        break
      case 'person': {
        const same = ui.person === +id
        clear()
        ui.person = +id
        ui.panel = 'person'
        let p = selected()
        if (!p) {
          clear()
          break
        }
        if (
          same ||
          p.x < view.left + 4 ||
          p.x > view.right - 5 ||
          p.y < view.top + 3 ||
          p.y > view.bottom - 2
        )
          view.focus(p.x, p.y)
        break
      }
      case 'friends':
      case 'profile':
        relationships = k === 'friends'
        $('panel').scrollTop = 0
        break
      case 'move':
        ui.follow = false
        ui.tool = 'move'
        ui.panel = null
        break
      case 'shift':
        Sim.shift(s, ui.person, id)
        break
      case 'follow':
        ui.follow = !ui.follow
        break
      case 'quiet':
        modal(null)
        quiet(!ui.quiet)
        break
      case 'focus':
        if (selected()) view.focus(selected().x, selected().y)
        break
      case 'pref':
        Sim.preference(s, ui.person, id)
        break
      case 'priority':
        Sim.prioritize(s, +id)
        break
      case 'cancel':
      case 'locate': {
        let j = s.jobs.find((v) => v.id === +id)
        if (!j) break
        if (k === 'locate') {
          view.focus(j.x, j.y)
          ui.cell = { x: j.x, y: j.y }
        } else {
          const error = Sim.cancel(s, j.id)
          if (error) message(error)
          else Sound.play('cancel')
        }
        break
      }
      case 'direct': {
        const { x, y } = ui.cell
        if (report(Sim.order(s, id, x, y))) clear()
        break
      }
      case 'build':
        clear()
        ui.tool = id
        break
      case 'tool':
        tool(id)
        break
      case 'back':
      case 'subclose':
        back()
        break
      case 'deliver': {
        const err = River.deliver(s, +id)
        if (!err) {
          modal(null)
          save()
          Sound.play('done')
          message('Shipment sent to ' + River.partners[+id].town)
        } else message(err)
        break
      }
      case 'trade':
      case 'guide':
      case 'menu':
      case 'new':
      case 'load':
        modal(k)
        break
      case 'resume':
        modal(null)
        break
      case 'save': {
        const ok = save(MANUAL)
        modal(null)
        message(ok ? 'Checkpoint saved' : 'Browser storage unavailable')
        break
      }
      case 'restore': {
        const data = read(MANUAL)
        if (data) {
          start(data)
          save()
          message('Checkpoint loaded')
        } else message('Checkpoint unavailable')
        break
      }
      case 'reset': {
        const input = $('seed')
        const n = input ? input.valueAsNumber : Math.floor(Math.random() * 100000)
        if (!Number.isInteger(n) || n < 0 || n > 999999) {
          input?.focus()
          input?.reportValidity()
          break
        }
        const scenario = id || s.world.scenario || 'camp'
        start(null, n, scenario)
        save()
        break
      }
      case 'choose':
        Sim.choose(s, +id)
        modal(null)
        save()
        break
      case 'keep':
        Sim.continue(s)
        modal(null)
        save()
        break
    }
    hud()
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-action]')
    if (b && (!ui.modal || $('modal').contains(b))) command(b.dataset.action)
    else if (e.target === $('modal')) command('back')
  })
  document.addEventListener('keydown', (e) => {
    if (!loaded || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape') {
      e.preventDefault()
      command('back')
      return
    }
    if (ui.modal) {
      if (e.key === 'Tab') {
        const controls = [...$('modal').querySelectorAll('button:enabled,input')]
        const i = controls.indexOf(document.activeElement)
        if (!controls.length) return
        e.preventDefault()
        controls[(i + (e.shiftKey ? -1 : 1) + controls.length) % controls.length].focus()
      }
      return
    }
    const key = e.key.toLowerCase()
    if (['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) {
      keys.add(key)
      e.preventDefault()
      return
    }
    const cmd =
      { ' ': 'pause', h: 'quiet', m: 'audio', home: 'home', '+': 'in', '=': 'in', '-': 'out', '?': 'guide' }[
        key
      ] || (/^[1-7]$/.test(key) ? 'tool:' + tools[+key - 1][0] : null)
    if (cmd) {
      e.preventDefault()
      if (!e.repeat) {
        if (ui.quiet && !['quiet', 'pause', 'audio', 'in', 'out', 'home'].includes(cmd)) quiet(false)
        command(cmd)
      }
    }
  })
  document.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
  function cancelDrag() {
    ui.drag = null
    pinch = null
    pointers.clear()
    map.classList.remove('dragging')
  }
  function hover(x, y) {
    const pos = view.pick(x, y, ui.tool)
    const freshDrag = ui.drag?.batch && ui.drag.moved && !ui.drag.plan
    if (
      freshDrag ||
      !ui.over ||
      ui.over.x !== pos.x ||
      ui.over.y !== pos.y ||
      ui.over.person !== pos.person
    ) {
      ui.over = pos
      ui.issue = ui.tool === 'inspect' ? null : Sim.check(s, ui.tool, pos.x, pos.y, ui.person)
      if (ui.drag?.batch && ui.drag.moved) {
        ui.drag.plan = Orders.plan(s, ui.tool, ui.drag.start, pos, null)
        ui.issue = ui.drag.plan.issue
      }
      hint()
    }
    return pos
  }
  function panStart(e) {
    if (!loaded || ui.modal) return
    if (ui.sub && !ui.quiet) {
      clear()
      hud()
      return
    }
    map.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    if (pointers.size > 1) {
      const [a, b] = [...pointers.values()]
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }
      ui.drag = null
      ui.over = null
      return
    }
    ui.over = null
    const pos = hover(e.clientX, e.clientY)
    const batch =
      !ui.quiet && ['gather', 'farm', 'path', 'wall', 'cancel', 'remove'].includes(ui.tool) && !e.button
    ui.drag = {
      x: e.clientX,
      y: e.clientY,
      sx: e.clientX,
      sy: e.clientY,
      start: pos,
      batch,
      button: e.button,
      moved: false,
    }
  }
  map.addEventListener('pointerdown', panStart)
  map.addEventListener('pointermove', (e) => {
    if (!loaded || ui.modal) return
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.clientX, e.clientY])
    if (pinch && pointers.size > 1) {
      const [a, b] = [...pointers.values()],
        d = Math.hypot(a[0] - b[0], a[1] - b[1]),
        x = (a[0] + b[0]) / 2,
        y = (a[1] + b[1]) / 2
      if (pinch.d > 5 && d > 5) view.magnify(d / pinch.d, x, y)
      view.pan(pinch.x - x, pinch.y - y)
      pinch = { x, y, d }
      return
    }
    const drag = ui.drag
    if (drag) {
      if (Math.hypot(drag.sx - e.clientX, drag.sy - e.clientY) > 5) drag.moved = true
      if (!drag.batch && drag.moved) {
        ui.follow = false
        map.classList.add('dragging')
        view.pan(drag.x - e.clientX, drag.y - e.clientY)
        ui.over = null
        drag.x = e.clientX
        drag.y = e.clientY
        return
      }
    }
    if (!ui.quiet && !ui.sub) hover(e.clientX, e.clientY)
  })
  map.addEventListener('pointerleave', () => {
    if (!ui.drag && loaded) {
      ui.over = null
      ui.issue = null
      hint()
    }
  })
  map.addEventListener('contextmenu', (e) => e.preventDefault())
  map.addEventListener('pointercancel', cancelDrag)
  function issueOrders(start, end) {
    const k = ui.tool
    const { marks, issue } = Orders.plan(s, k, start, end, k === 'move' ? ui.person : null, true)
    const n = marks.length
    if (!n) {
      report(issue)
      return
    }
    Sound.play(k === 'gather' ? 'gather' : k === 'cancel' ? 'cancel' : 'place')
    if (n > 1) message(n + (k === 'cancel' ? ' orders cancelled' : ' orders queued'), 1500)
    if (['move', 'cabin', 'stock', 'tent', 'fire', 'beacon'].includes(k)) clear()
  }
  map.addEventListener('pointerup', (e) => {
    pointers.delete(e.pointerId)
    if (pinch) {
      if (!pointers.size) pinch = null
      return
    }
    const d = ui.drag
    cancelDrag()
    if (!d || ui.modal || (d.moved && !d.batch)) return
    if (ui.quiet) {
      quiet(false)
      hud()
      return
    }
    const pos = hover(e.clientX, e.clientY)
    if (d.button === 2) {
      if (selected() && ui.tool === 'inspect') {
        let [x, y] = view.point(e.clientX, e.clientY).map(Math.round)
        report(Sim.order(s, 'move', x, y, ui.person))
      } else clear()
    } else if (d.button === 0) {
      if (ui.tool === 'inspect') {
        inspect(pos)
        Sound.play('click')
      } else issueOrders(d.batch && d.moved ? d.start : pos, pos)
    }
    ui.over = null
    ui.issue = null
    hud()
  })
  map.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (!loaded || ui.modal) return
      view.magnify(
        Math.exp(-clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? 0.012 : 0.002), -0.42, 0.42)),
        e.clientX,
        e.clientY,
      )
      hover(e.clientX, e.clientY)
    },
    { passive: false },
  )
  function navigate(e) {
    ui.follow = false
    let rect = $('mini').getBoundingClientRect()
    view.focus(
      ((e.clientX - rect.left) / rect.width) * s.world.w - 0.5,
      ((e.clientY - rect.top) / rect.height) * s.world.h - 0.5,
    )
    view.minimap(s)
  }
  $('mini').addEventListener('pointerdown', (e) => {
    $('mini').setPointerCapture(e.pointerId)
    navigate(e)
  })
  $('mini').addEventListener('pointermove', (e) => {
    if ($('mini').hasPointerCapture(e.pointerId)) navigate(e)
  })
  let tipTimer, tipOwner
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return
    const el = e.target.closest('[data-tip]')
    if (el === tipOwner) return
    tipOwner = el
    clearTimeout(tipTimer)
    $('tip').hidden = true
    if (!el) return
    tipTimer = setTimeout(() => {
      if (!el.isConnected || el !== tipOwner || ui.quiet) return
      const r = el.getBoundingClientRect(),
        a = $('tip')
      a.textContent = el.dataset.tip
      a.hidden = false
      a.style.left = clamp(r.left + r.width / 2 - a.offsetWidth / 2, 5, innerWidth - a.offsetWidth - 5) + 'px'
      a.style.top =
        (r.bottom + 12 + a.offsetHeight > innerHeight ? r.top - a.offsetHeight - 9 : r.bottom + 9) + 'px'
    }, 450)
  })
  document.addEventListener('visibilitychange', () => {
    last = performance.now()
    if (document.hidden) {
      keys.clear()
      cancelDrag()
      save()
    }
  })
  window.addEventListener('blur', () => {
    keys.clear()
    cancelDrag()
  })
  window.addEventListener('pagehide', () => save())
  function frame(now) {
    if (!loaded) return
    const dt = clamp((now - last) / 1000, 0, 0.2)
    last = now
    if (keys.size) {
      ui.follow = false
      const has = (a, b) => +(keys.has(a) || keys.has(b))
      view.pan(
        (has('d', 'arrowright') - has('a', 'arrowleft')) * dt * 650,
        (has('s', 'arrowdown') - has('w', 'arrowup')) * dt * 650,
      )
      ui.over = null
    }
    if (!paused()) {
      const active = s.jobs.filter((j) => j.worker && j.progress > 0)
      Sim.step(s, dt * ui.speed)
      for (const j of active)
        if (j.progress >= 1) {
          Sound.play('done')
          view.complete(j, elapsed)
        }
      elapsed += dt * Math.sqrt(ui.speed)
      checkEvent()
    }
    if (ui.follow && selected()) {
      const p = selected(),
        f = 1 - Math.exp(-dt * 10)
      view.focus(view.cx + (p.x - view.cx) * f, view.cy + (p.y - view.cy) * f)
    }
    if (now - lastHud > 200) {
      hud()
      lastHud = now
    }
    if (now - lastSave > 15000) {
      save()
      lastSave = now
    }
    view.draw(s, ui, elapsed)
    requestAnimationFrame(frame)
  }
  Render.ready
    .then(() => {
      setup()
      start(read(AUTO))
      requestAnimationFrame(frame)
    })
    .catch((e) => {
      $('boot').textContent = 'Unable to open the valley. ' + e.message
      console.error(e)
    })
})()

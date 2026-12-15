// Brackenwake soundscape. Only enable(true), from a player gesture, opens audio.
globalThis.Sound = (() => {
  'use strict'

  let ctx, master, forest, river, breeze, rain, noise, sleepTimer
  let enabled = false,
    paused = false,
    hour = 9,
    weather = 'Clear'
  let nextBird = 0,
    nextCricket = 0,
    nextEmber = 0,
    nextThunder = 0
  const last = Object.create(null)
  const voices = new Set()
  const random = (lo, hi) => lo + (hi - lo) * Math.random()

  function volume(output, initial = 0) {
    const gain = ctx.createGain()
    gain.gain.value = initial
    gain.connect(output)
    return gain
  }

  function filtered(source, hz, q) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    source.connect(filter)
    return filter
  }

  // Bake dense droplets once. Short rising bubbles break up the stream, and
  // little bursts of noise give the rain the texture of drops hitting leaves.
  function texture(seconds, wet) {
    const rate = 22050
    const buffer = ctx.createBuffer(2, Math.ceil(seconds * rate), rate)
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c)
      for (let i = 0; i < data.length; i++) data[i] = random(-1, 1)
      for (let j = 0; j < seconds * (wet ? 75 : 26); j++) {
        const len = Math.floor(rate * random(0.018, 0.07))
        const start = Math.floor(random(0, data.length - len))
        const pitch = (2 * Math.PI * random(380, 1500)) / rate
        const amplitude = random(0.2, wet ? 3.5 : 1.25)
        for (let i = 0; i < len; i++) {
          const u = i / len
          const fade = (1 - u) * (1 - u)
          const shape = Math.min(1, u * 16) * fade * fade
          const grain = wet ? random(-1, 1) : Math.sin(i * pitch * (1 + u * 0.19))
          data[start + i] += amplitude * grain * shape
        }
      }
    }
    return buffer
  }

  function layer(buffer, rate, hz, q) {
    const gain = volume(forest)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.playbackRate.value = rate
    filtered(source, hz, q).connect(gain)
    source.start()
    return gain.gain
  }

  function setup() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    ctx = new Audio()
    master = volume(ctx.destination)
    forest = volume(master)
    noise = texture(7.3, true)
    const water = texture(9.7, false)
    river = layer(water, 1, 540, 0.66)
    layer(water, 0.87, 1900, 0.8).value = 0.015
    breeze = layer(noise, 0.72, 165, 0.7)
    rain = layer(noise, 1, 3700, 0.88)
    document.addEventListener('visibilitychange', sync)
  }

  function sync() {
    if (!ctx) return
    clearTimeout(sleepTimer)
    const awake = enabled && !document.hidden
    master.gain.setTargetAtTime(awake ? 0.8 : 0, ctx.currentTime, 0.025)
    if (awake) {
      ctx.resume().catch(() => {})
      update(hour, weather, paused)
    } else {
      sleepTimer = setTimeout(() => {
        // A suspended context freezes its clock. Discard old cues before sleep.
        for (const src of voices) src.stop()
        voices.clear()
        ctx.suspend().catch(() => {})
      }, 200)
    }
  }

  function enable(on) {
    enabled = !!on
    if (enabled && !ctx) {
      try {
        setup()
      } catch {
        if (ctx) ctx.close().catch(() => {})
        ctx = null
        enabled = false
      }
    }
    sync()
    return enabled
  }

  // A sound is either a swept partial or a filtered grain. All voices stop
  // on the audio clock, even if the game loop is paused or the tab is hidden.
  function voice(output, at, duration, gain, hz, endHz, attack, pan = 0) {
    const grain = !endHz
    const src = grain ? ctx.createBufferSource() : ctx.createOscillator()
    const env = volume(output)
    let node = src
    if (grain) {
      src.buffer = noise
      node = filtered(src, hz, 1.25)
    } else {
      src.frequency.setValueAtTime(hz, at)
      src.frequency.exponentialRampToValueAtTime(endHz, at + duration)
    }
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner()
      panner.pan.value = pan
      node.connect(panner)
      node = panner
    }
    node.connect(env)
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(gain, at + attack)
    env.gain.exponentialRampToValueAtTime(0.00001, at + duration)
    if (grain) src.start(at, random(0, noise.duration - duration))
    else src.start(at)
    src.stop(at + duration)
    voices.add(src)
    src.onended = () => voices.delete(src)
  }

  function update(time, sky, isPaused) {
    hour = time
    weather = sky
    paused = isPaused
    if (!ctx || !enabled || document.hidden) return
    const t = ctx.currentTime
    const night = hour < 5 || hour >= 19
    const storm = weather === 'Storm'
    const wet = storm || weather === 'Rain'
    const gust = 1 + 0.24 * Math.sin(0.61 * t) + 0.18 * Math.cos(1.19 * t)
    forest.gain.setTargetAtTime(paused ? 0.22 : weather === 'Fog' ? 0.7 : 1, t, 0.3)
    river.setTargetAtTime(0.069 + 0.008 * Math.sin(1.37 * t), t, 0.5)
    breeze.setTargetAtTime(gust * (storm ? 0.095 : night ? 0.03 : 0.045), t, 0.9)
    rain.setTargetAtTime(storm ? 0.045 : wet ? 0.03 : 0, t, 1.2)
    if (paused) return

    if (!night && !wet && t >= nextBird) {
      const pan = random(-0.72, 0.72)
      const f = random(1550, 2440)
      const at = t + random(0.04, 0.24)
      voice(forest, at, 0.15, 0.012, f, f * 1.65, 0.036, pan)
      voice(forest, at + 0.125, 0.19, 0.009, f * 1.35, f * 0.85, 0.033, pan)
      if (Math.random() < 0.55) voice(forest, at + 0.34, 0.13, 0.008, f, f * 1.34, 0.03, pan)
      nextBird = t + random(5, 16) * (hour < 8 ? 0.6 : 1)
    }
    if (night && !wet && t >= nextCricket) {
      const pan = random(-0.8, 0.8)
      const f = random(3400, 4300)
      for (let i = 0; i < 4; i++) {
        voice(forest, t + i * 0.058, 0.055, 0.005, f, f * 0.96, 0.014, pan)
      }
      nextCricket = t + random(1.3, 4.7)
    }
    if (night && !storm && t >= nextEmber) {
      voice(forest, t + random(0, 0.2), 0.09, 0.065, random(900, 3200), 0, 0.002, 0.22)
      voice(forest, t + 0.2, 0.25, 0.035, 480, 0, 0.014, 0.24)
      nextEmber = t + random(0.6, 3.2)
    }
    if (storm && t >= nextThunder) {
      voice(forest, t, 4.5, 0.28, 87, 0, 0.8, -0.24)
      voice(forest, t + 0.68, 3.7, 0.18, 127, 0, 0.56, 0.18)
      nextThunder = t + random(15, 33)
    }
  }

  function play(name) {
    if (!ctx || !enabled || document.hidden) return
    const t = ctx.currentTime
    if (t - last[name] < (name === 'click' ? 0.045 : 0.13)) return
    last[name] = t
    const tap = (delay, hz, level, length) => {
      const f = hz * random(0.98, 1.02)
      voice(master, t + delay, length, level, f, f * 0.65, 0.003)
      voice(master, t + delay, length * 0.65, level * 1.8, f * 3, 0, 0.002)
    }
    const bell = (delay, f, level) => {
      voice(master, t + delay, 0.72, level, f, f, 0.01)
      voice(master, t + delay, 0.27, level * 0.29, f * 2.01, f * 2, 0.005)
    }
    switch (name) {
      case 'click':
        tap(0, 690, 0.066, 0.082)
        break
      case 'cancel':
        tap(0, 370, 0.065, 0.12)
        break
      case 'place':
        tap(0, 185, 0.14, 0.29)
        tap(0.065, 415, 0.079, 0.16)
        break
      case 'gather':
        voice(master, t, 0.25, 0.12, 2650, 0, 0.035)
        tap(0.055, 560, 0.075, 0.13)
        break
      case 'done':
        bell(0, 660, 0.055)
        bell(0.105, 880, 0.047)
        break
      case 'event':
        bell(0, 440, 0.064)
        bell(0.19, 554, 0.055)
        break
      case 'win':
        ;[440, 554, 660, 880, 1108].forEach((f, i) => bell(i * 0.145, f, 0.075))
        break
      case 'error':
        tap(0, 290, 0.085, 0.16)
        tap(0.102, 220, 0.085, 0.19)
        break
    }
  }

  return { enable, update, play }
})()

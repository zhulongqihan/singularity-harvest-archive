(() => {
  'use strict'
  let ctx, master, growl
  let muted = false
  const volume = 0.19

  function unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio) return
    try {
      if (!ctx) {
        const audio = new Audio()
        master = audio.createGain()
        master.gain.value = muted ? 0 : volume
        master.connect(audio.destination)
        ctx = audio
      }
      if (ctx.state !== 'running') return ctx.resume().catch(() => {})
    } catch { /* Audio may be disabled in an embedded browser. */ }
  }

  function mute(on) {
    muted = !!on
    if (ctx) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.008)
  }

  function tone(startHz, endHz, amplitude, duration, type = 'sine', delay = 0, attack = 0.004) {
    if (!ctx || muted) return
    const t = ctx.currentTime + delay
    const voice = ctx.createOscillator()
    const env = ctx.createGain()
    voice.type = type
    voice.frequency.setValueAtTime(startHz, t)
    voice.frequency.exponentialRampToValueAtTime(endHz, t + duration)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(amplitude, t + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    voice.connect(env)
    env.connect(master)
    voice.onended = () => { voice.disconnect(); env.disconnect() }
    voice.start(t)
    voice.stop(t + duration)
  }

  function gong() {
    tone(111, 62, 0.50, 0.12, 'triangle')
    // Inharmonic plate modes bloom behind the muted mallet strike.
    tone(136, 145, 0.31, 1.28, 'sine', 0.012, 0.030)
    tone(328, 319, 0.13, 0.80, 'sine', 0.016, 0.042)
    tone(478, 469, 0.09, 0.59, 'sine', 0.020, 0.035)
    tone(714, 703, 0.05, 0.38, 'sine', 0.016, 0.022)
  }

  function charge(on) {
    if (!ctx) return
    const t = ctx.currentTime
    if (!on) {
      if (!growl) return
      growl.env.gain.setTargetAtTime(0, t, 0.008)
      growl.voice.stop(t + 0.05)
      growl = null
      return
    }
    if (growl || muted) return
    const voice = ctx.createOscillator()
    const env = ctx.createGain()
    voice.type = 'triangle'
    voice.frequency.setValueAtTime(51, t)
    voice.frequency.setTargetAtTime(92, t, 0.48)
    env.gain.setValueAtTime(0, t)
    env.gain.setTargetAtTime(0.23, t, 0.12)
    voice.connect(env)
    env.connect(master)
    voice.onended = () => { voice.disconnect(); env.disconnect() }
    voice.start(t)
    growl = { voice, env }
  }

  function bite(strong) {
    charge(false)
    tone(strong ? 134 : 112, strong ? 37 : 55, strong ? 0.65 : 0.40, strong ? 0.21 : 0.13)
    tone(1920, 1180, strong ? 0.18 : 0.12, 0.037, 'triangle')
    tone(2570, 1740, 0.08, 0.024, 'sine', 0.012)
    if (strong) tone(299, 87, 0.18, 0.10, 'triangle', 0.009)
  }

  function miss() {
    charge(false)
    tone(440, 190, 0.17, 0.060, 'triangle')
  }

  globalThis.HoundSound = { unlock, mute, gong, charge, bite, miss }
})()

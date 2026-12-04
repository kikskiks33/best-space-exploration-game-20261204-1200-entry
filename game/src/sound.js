// Sound, synthesized live with WebAudio — no audio files, nothing to load.
// A ping when a scan lands, a little chime for a discovery, a low hum while
// the engine burns, and a soft alarm when the hull complains. M starts muted
// in a screenshot scene and the mute button does the rest.
export function createSound() {
  let ctx = null;
  let muted = false;
  let hum = null;

  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ac = ensure();
    if (!ac || muted) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.08, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(g); g.connect(ac.destination);
    osc.start(); osc.stop(ac.currentTime + dur);
  }

  return {
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (!muted) ensure(); return muted; },
    unlock() { ensure(); },
    ping() { tone(880, 0.5, 'sine', 0.06, 1320); },
    discovery() { tone(523, 0.18, 'triangle', 0.09); setTimeout(() => tone(784, 0.3, 'triangle', 0.09), 120); },
    dock() { tone(392, 0.2, 'sine', 0.07); setTimeout(() => tone(523, 0.25, 'sine', 0.07), 140); },
    alarm() { tone(220, 0.25, 'square', 0.05, 180); },
    setThrust(on) {
      const ac = ensure();
      if (!ac) return;
      if (on && !muted && !hum) {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sawtooth'; osc.frequency.value = 55;
        g.gain.value = 0.025;
        osc.connect(g); g.connect(ac.destination);
        osc.start();
        hum = { osc, g };
      } else if ((!on || muted) && hum) {
        try { hum.osc.stop(); } catch { /* already stopped */ }
        hum = null;
      }
    },
  };
}

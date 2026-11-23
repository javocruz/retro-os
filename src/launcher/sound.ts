/**
 * Our own power-on and switch-off sounds (HANDBOOK 7.2), synthesised with Web Audio so there is no recording
 * to license: a soft thump with a burst of static, like a CRT's high voltage coming on or collapsing.
 * They only ever play from a click, so browsers' autoplay rules are satisfied.
 */

const STORAGE_KEY = "retro-os:sound";

/** The visitor's choice; on by default. Storage can be missing or blocked (private mode), so never throw. */
export function soundEnabled(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): boolean {
  try {
    return storage?.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean, storage: Pick<Storage, "setItem"> | undefined = safeStorage()) {
  try {
    storage?.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // Not remembered this time; the toggle still works for this visit.
  }
}

let context: AudioContext | undefined;

export function playCrt(kind: "on" | "off") {
  if (!soundEnabled() || typeof AudioContext === "undefined") return;
  try {
    context ??= new AudioContext();
    void context.resume();
    const ctx = context;
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = 0.18;
    out.connect(ctx.destination);

    // Thump: a short low sine dropping in pitch (off) or rising (on).
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(kind === "on" ? 55 : 110, t);
    thump.frequency.exponentialRampToValueAtTime(kind === "on" ? 110 : 40, t + 0.18);
    thumpGain.gain.setValueAtTime(0.0001, t);
    thumpGain.gain.exponentialRampToValueAtTime(1, t + 0.01);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    thump.connect(thumpGain).connect(out);
    thump.start(t);
    thump.stop(t + 0.3);

    // Static: band-passed noise, longer on power-on (the picture "charging up").
    const length = kind === "on" ? 0.35 : 0.18;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 3200;
    band.Q.value = 0.8;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.35;
    noise.connect(band).connect(noiseGain).connect(out);
    noise.start(t + 0.02);
  } catch {
    // Sound is decoration: never let it break a switch.
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

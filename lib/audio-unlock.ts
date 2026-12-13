/**
 * Mobile browsers (iOS Safari, in-app webviews) only let a page make sound if the audio is started synchronously inside
 * a tap or key handler, and iOS also mutes Web Audio while the ringer switch is on silent. This tiny module (kept out of
 * the lazily loaded synth) does both unlocks inside the gesture:
 *  - creates/resumes the AudioContext and plays one silent sample through it;
 *  - asks for the "playback" audio session (Safari 17+) and, as a fallback for older iOS, keeps a silent <audio>
 *    element looping, which moves the page to the media channel so the silent switch no longer mutes it.
 */

let ctx: AudioContext | null = null;
let media: HTMLAudioElement | null = null;

/** A short silent 8-bit mono WAV, as a blob URL. */
function silentWav() {
  const rate = 8000;
  const n = rate / 2;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  str(36, 'data');
  v.setUint32(40, n, true);
  for (let k = 0; k < n; k++) v.setUint8(44 + k, 128); // 128 = silence for 8-bit PCM
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

/** Call synchronously from a click/tap/key handler. Returns the shared AudioContext (running, or about to be). */
export function unlockAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
  } catch {}
  ctx ??= new AC();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  try {
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, 22050);
    src.connect(ctx.destination);
    src.start(0);
  } catch {}
  try {
    if (!media) {
      media = document.createElement('audio');
      media.src = silentWav();
      media.loop = true;
      media.setAttribute('playsinline', '');
      media.setAttribute('x-webkit-airplay', 'deny');
      media.preload = 'auto';
    }
    media.play().catch(() => {});
  } catch {}
  return ctx;
}

/** Let the silent keep-alive stop when the soundtrack is off, so the phone's media controls go away. */
export function releaseAudio() {
  try {
    media?.pause();
  } catch {}
}

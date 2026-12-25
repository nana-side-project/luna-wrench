"""Build the soft "felt" piano notes of the music (src/assets/audio/piano/*.mp3) from CC0 recordings.

Source: VSCO 2 Community Edition, "Upright Piano", CC0 1.0 (see docs/art/CREDITS.md). Get it, outside this repository, with
  git clone --depth 1 --filter=blob:none --no-checkout https://github.com/sgossner/vsco-2-ce vsco
  cd vsco && git sparse-checkout set --no-cone '/Keys/Upright Piano/*dyn[12]*' '/LICENSE' && git checkout HEAD
Run:  python3 art/audio/piano.py <vsco folder> [wav folder for checking]      (needs numpy, and ffmpeg with libmp3lame)

Each note: partials found and fitted -> room noise removed between the partials -> tuned to A4 = 440 ->
highs tamed as by a strip of felt -> decay evened out across the keyboard -> equal loudness -> fade to nothing -> MP3.
"""
import hashlib
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'src/assets/audio/piano'
SR = 44100
# MIDI numbers: one recording every four semitones, so no note is shifted by more than two.
NOTES = list(range(33, 94, 4))
# Per note: touch layer of the recording (1 softest) and microphone (0 left, 1 right), chosen by measuring which of the
# four is best in tune with itself and beats least. SHA-256 of the sources behind the files in the repository.
PICK = {41: (1, 0), 49: (2, 1), 57: (2, 1), 65: (2, 1), 77: (2, 1), 81: (2, 1), 85: (2, 1)}
SHA = {
    33: '80ade36a6030d83d868b6abbd1e9ab6f85ec2494cfe25d2affffd88f453e81e0',
    37: '52be11ac2a57389f2d12cbd82df9b175da7b60e423d8a1154e1d7fc3340ecd6e',
    41: '6bdbe8457f7b921ddfd2456aa5dd5932e60a687ca6fb255b3b80ffc6eecbd199',
    45: '9accd92b779985736589d7bf25b93f1d6d508830d2f2aad3e76a481549cc1ca2',
    49: '0bdf66b89c2cd8042118b2cf9898aab334820fff7538b8553655a3d11d2ba107',
    53: '87b90b8161b5ddac5f1e81cce7895c726aff220e735586059c7ed684a5ae82dc',
    57: 'fb39ae501f7dde4aa3626d2e382b3709962cbe5d48b6c001ba7c911d1ffb6aeb',
    61: 'dc314226819e7af0768cd7fc08933f5e5b550083145e05af630fd7556f4d3913',
    65: '9a4e03fa389b7e59ea6b3a6719eef52be8d607844283c7163662030f57b60942',
    69: 'a00ae1a2b2a78c154b067a9709afc1ce2d3be9f08d9f4ad3c9c869a7db80eb75',
    73: '4e668e75c3922c79ef06bd46806224dbf8dbfa0be1569847a1cd17e573a967ec',
    77: '84fe87bd24dc93d354213f730517a29f485c40715d5959af97976b364110b70a',
    81: '4b558995c108f7f1dcede12c7e0444caa2658205fea34a314abf485dc6b7e710',
    85: '8a4b127b8420c276d8935495d13b4e493c3eaa8f8aaef75bbc4f74d6437160f2',
    89: 'c5305eb820902b66b0a55768733956ff21d98692810d6e2cec24d68879ef5fcd',
    93: '87ef3cb2e7f234b56ca70ff323e2714bccd80d771fc6ac02dfef3405c217085c',
}


def source(folder: Path, midi: int) -> Path:
    return folder / 'Keys/Upright Piano' / f'Player_dyn{PICK.get(midi, (2, 0))[0]}_rr1_{(midi - 21) // 2:03d}.wav'


def read(p: Path, mic: int) -> np.ndarray:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(p), '-f', 'f32le', '-ar', str(SR), '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, '<f4').reshape(-1, 2)[:, mic].astype(float)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def fit_partials(x: np.ndarray, midi: int):
    """Frequency of partial 1 and the stretch B of a stiff string: f_n = n f1 sqrt((1 + B n^2) / (1 + B))."""
    nominal = 440 * 2 ** ((midi - 69) / 12)
    n = int(1.5 * SR)
    seg = x[int(0.12 * SR):][:n] * np.hanning(n)
    spec = np.abs(np.fft.rfft(seg, 2 ** 20))
    fr = np.fft.rfftfreq(2 ** 20, 1 / SR)
    best = (-1.0, nominal, 0.0)
    count = min(12, int(5000 / nominal))
    for cents in np.arange(-30, 31, 1.0):
        f1 = nominal * 2 ** (cents / 1200)
        for b in [0] + list(np.geomspace(2e-5, 4e-3, 30)):
            k = np.arange(1, count + 1)
            f = k * f1 * np.sqrt((1 + b * k * k) / (1 + b))
            score = np.interp(f, fr, spec)
            s = np.sum(np.sqrt(score) / np.sqrt(k))
            if s > best[0]:
                best = (s, f1, b)
    _, f1, b = best
    # What the ear takes for the pitch: the loudest of the first partials, as if they were harmonic.
    w, c = [], []
    for k in range(1, min(6, count) + 1):
        f = k * f1 * np.sqrt((1 + b * k * k) / (1 + b))
        m = (fr > f * 0.988) & (fr < f * 1.012)
        i = np.argmax(np.where(m, spec, 0))
        w.append(spec[i] / k)
        c.append(1200 * np.log2(fr[i] / (k * nominal)))
    return f1, b, float(np.average(c, weights=w))


def keep_partials(x: np.ndarray, f1: float, b: float) -> np.ndarray:
    """The ringing part without the room: only narrow bands round the partials. The knock of the attack stays."""
    n, hop = 8192, 1024
    pad = np.concatenate([np.zeros(n), x, np.zeros(n)])
    win = np.hanning(n + 1)[:-1]
    fr = np.fft.rfftfreq(n, 1 / SR)
    mask = np.zeros(len(fr))
    width = min(11.0, f1 * 0.16)
    for k in range(1, 60):
        f = k * f1 * np.sqrt((1 + b * k * k) / (1 + b))
        if f > 9000:
            break
        mask = np.maximum(mask, 1 - smoothstep(width, width * 2.2, np.abs(fr - f)))
    out, norm = np.zeros(len(pad)), np.zeros(len(pad))
    for i in range(0, len(pad) - n, hop):
        out[i:i + n] += np.fft.irfft(np.fft.rfft(pad[i:i + n] * win) * mask, n) * win
        norm[i:i + n] += win * win
    ring = (out / np.maximum(norm, 1e-6))[n:n + len(x)]
    t = np.arange(len(x)) / SR
    m = smoothstep(0.05, 0.22, t)
    return x * (1 - m) + ring * m


def spectrum_gain(x: np.ndarray, gain) -> np.ndarray:
    n = 2 ** int(np.ceil(np.log2(len(x) + SR // 2)))
    return np.fft.irfft(np.fft.rfft(x, n) * gain(np.fft.rfftfreq(n, 1 / SR)), n)[:len(x)]


def envelope(x: np.ndarray, seconds: float) -> np.ndarray:
    k = int(seconds * SR)
    c = np.cumsum(np.concatenate([np.zeros(k), x * x, np.zeros(k)]))
    return np.sqrt(np.maximum(c[2 * k:] - c[:-2 * k], 0) / (2 * k) + 1e-14)[:len(x)]


def felt(midi: int, f1: float):
    corner = max(1150.0, 1.7 * f1)

    def g(f):
        hi = 1 / np.sqrt(1 + (f / corner) ** 3)          # felt on the strings: a gentle roll-off
        air = 1 / np.sqrt(1 + (f / 4200) ** 8)           # and no edge at all
        lo = smoothstep(0.35 * f1, 0.8 * f1, f)          # no rumble of the stage
        body = 1 - 0.3 * np.exp(-((f / 95) ** 2))        # the case booms a little in the bass
        # The hammer's knock lies under high notes: keep a trace of it.
        return hi * air * np.maximum(lo, 0.12 * smoothstep(90, 160, f)) * body

    return g


def loudness(x: np.ndarray) -> float:
    """RMS of the first 1.2 s with a rough A-like weighting."""
    y = spectrum_gain(x[:int(1.2 * SR)], lambda f: f ** 2 / (f ** 2 + 260 ** 2))
    return float(np.sqrt(np.mean(y * y)))


def build(folder: Path, midi: int) -> np.ndarray:
    p = source(folder, midi)
    got = hashlib.sha256(p.read_bytes()).hexdigest()
    if SHA.get(midi) != got:
        print(f"    {midi}: '{got}',")
    x = read(p, PICK.get(midi, (2, 0))[1])
    on = int(np.argmax(np.abs(x) > 0.05 * np.abs(x).max()))
    x = x[max(0, on - int(0.004 * SR)):]
    x[:int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR)) ** 2
    f1, b, cents = fit_partials(x, midi)
    x = keep_partials(x[:int(12 * SR)], f1, b)
    # Equal temperament, stretched a hair in the top octave as tuners do.
    want = 3.0 * max(0, (midi - 76) / 17)
    ratio = 2 ** ((want - cents) / 1200)
    pos = np.arange(int(len(x) / ratio) - 2) * ratio
    n = 2 ** int(np.ceil(np.log2(len(x) + 4096)))
    up = np.fft.irfft(np.fft.rfft(x, n), n * 4) * 4
    x = np.interp(pos * 4, np.arange(len(up)), up)
    x = spectrum_gain(x, felt(midi, f1))

    # Decay: this piano drops fast and then sings on quietly, each note differently. Follow one curve, smoothly.
    t = np.arange(len(x)) / SR
    u = (midi - 33) / 60
    length = 8.2 - 1.0 * u - 3.1 * u * u
    e = 20 * np.log10(envelope(x, 0.15))
    e -= np.max(e[:SR // 2])
    fast, slow = 4 + 5 * u, 2.6 + 3.0 * u
    target = -fast * (1 - np.exp(-t / 0.7)) - slow * t
    fix = np.clip(target - e, -8, 15)
    step, k = SR // 100, 35
    h = np.hanning(2 * k + 1)
    slowly = np.convolve(np.pad(fix[::step], k, mode='edge'), h / h.sum(), 'valid')
    fix = np.interp(np.arange(len(fix)), np.arange(len(slowly)) * step, slowly)
    fix *= smoothstep(0.02, 0.5, t)
    x *= 10 ** (fix / 20)
    # The strings of one high note beat against each other: even most of that out.
    if midi >= 65:
        e = 20 * np.log10(envelope(x, 0.05)[::step])
        ts = np.arange(len(e)) * step / SR
        h = np.hanning(121)
        calm = np.convolve(np.pad(e, 60, mode='edge'), h / h.sum(), 'valid')
        g = 0.8 * np.clip(calm - e, -9, 9) * smoothstep(0.1, 0.45, ts)
        x *= 10 ** (np.interp(t, ts, g) / 20)
    x = x[:int(length * SR)]
    t = t[:len(x)]
    x *= np.cos(0.5 * np.pi * np.clip((t - 0.45 * length) / (0.55 * length), 0, 1)) ** 2
    # Hammer through felt: nothing starts faster than a few milliseconds.
    x *= smoothstep(-0.0005, 0.009 - 0.003 * u, t)
    # A soft touch: where the hammer stands out from the note, bring it down.
    x /= loudness(x)
    top = 3.7 * np.sqrt(np.mean(x[:SR] ** 2))
    peaks = np.abs(x)[:SR // 2]
    run = np.array([peaks[max(0, i - 700):i + 700].max() for i in range(0, len(peaks), 100)])
    h = np.hanning(17)
    g = np.convolve(np.pad(np.minimum(1, top / np.maximum(run, 1e-9)) ** 0.7, 8, mode='edge'), h / h.sum(), 'valid')
    x[:len(peaks)] *= np.interp(np.arange(len(peaks)), np.arange(len(run)) * 100, g)
    return x * 0.05 * 10 ** (-(1.5 * (1 - u) + 1.5 * u) / 20)


def main() -> None:
    folder = Path(sys.argv[1])
    wavs = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    OUT.mkdir(parents=True, exist_ok=True)
    notes = {m: build(folder, m) for m in NOTES}
    peak = max(float(np.abs(x).max()) for x in notes.values())
    total = 0
    for m, x in notes.items():
        pcm = (x * 0.8 / peak).astype('<f4').tobytes()
        src = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-']
        f = OUT / f'p{m}.mp3'
        subprocess.run(src + ['-ar', '32000', '-c:a', 'libmp3lame', '-q:a', '3', '-map_metadata', '-1', '-id3v2_version', '0', str(f)], input=pcm, check=True)
        if wavs:
            wavs.mkdir(parents=True, exist_ok=True)
            subprocess.run(src + ['-c:a', 'pcm_f32le', str(wavs / f'p{m}.wav')], input=pcm, check=True)
        total += f.stat().st_size
    print(f'{len(notes)} notes, {total} bytes')


main()

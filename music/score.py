"""The music, written out as notes and played by sampled instruments. It makes one MP3 for each layer in src/music/.

    apt install fluidsynth musescore-general-soundfont ffmpeg && pip install mido numpy scipy
    python3 music/score.py            # writes the layers
    python3 music/score.py mix.wav    # and a walk through the moods, to listen to

Every layer is the same 32 bars, so they can fade in and out over each other at any moment. It is slow, at 64 beats a minute, but the
tense layers play sixteenths, which sounds twice as fast.
"""
import json
import random
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import mido
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

FONT = '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'
OUT = Path(__file__).parent.parent / 'src/music'
RATE, BPM, BARS, TICKS = 48000, 64, 32, 480
BAR = 4 * 60 / BPM  # seconds
MIX = json.loads((OUT / 'mix.json').read_text())  # how loud each layer is at some levels of danger
LOOP = int(BARS * BAR * RATE)
LEAD = RATE  # an MP3 starts and ends a little off, so a second of the loop is repeated on both ends. LEAD in src/ui/music.ts is the same

NOTES = {n: i for i, n in enumerate('C C# D Eb E F F# G Ab A Bb B'.split())}
note = lambda n: NOTES[n[:-1]] + 12 * (int(n[-1]) + 1)
CHORDS = {'Dm': 'D F A', 'Bb': 'Bb D F', 'C': 'C E G', 'Gm': 'G Bb D', 'Asus': 'A D E', 'A': 'A C# E', 'F': 'F A C', 'Eb': 'Eb G Bb', 'D': 'D F# A'}

# each bar: the chord, its bass, and the top note of the strings
HARMONY = [
    # far away, over one low D
    ('Dm', 'D', 'A4'), ('Bb', 'D', 'Bb4'), ('C', 'D', 'G4'), ('Dm', 'D', 'A4'), ('Dm', 'D', 'D5'), ('Gm', 'D', 'D5'), ('Bb', 'D', 'F5'), ('Asus', 'D', 'E5'),
    # the theme
    ('Dm', 'D', 'F5'), ('F', 'C', 'F5'), ('Bb', 'Bb', 'D5'), ('F', 'A', 'C5'), ('Gm', 'G', 'D5'), ('Dm', 'F', 'D5'), ('Eb', 'Eb', 'Eb5'), ('A', 'A', 'E5'),
    # the empire in full, up into the major
    ('Bb', 'Bb', 'F5'), ('C', 'C', 'G5'), ('D', 'D', 'A5'), ('D', 'D', 'F#5'), ('Gm', 'Bb', 'G5'), ('D', 'A', 'F#5'), ('Eb', 'Eb', 'G5'), ('A', 'A', 'E5'),
    # and away again
    ('Dm', 'D', 'F5'), ('Bb', 'Bb', 'F5'), ('F', 'A', 'C5'), ('C', 'C', 'C5'), ('Gm', 'G', 'Bb4'), ('Gm', 'D', 'Bb4'), ('Asus', 'A', 'A4'), ('A', 'A', 'A4'),
]  # fmt: skip
SWELL = [66, 70, 73, 70, 74, 78, 81, 77, 81, 83, 84, 83, 86, 87, 90, 88, 95, 102, 108, 104, 99, 98, 95, 88, 83, 81, 79, 77, 75, 73, 70, 67]

# melodies: the first bar, then notes and how many beats they last
HORN_CALL = (4, 'D4 3 E4 1 G4 3 D4 1 F4 4 E4 4')
THEME = (8, 'D4 2 A4 2 G4 1 F4 1 C4 2 D4 2 F4 1 Bb4 1 A4 4 Bb4 2 A4 1 G4 1 F4 2 A4 2 G4 2 Bb4 1 G4 1 D4 2 C#4 2')
FULL = (16, 'D5 2 F5 2 E5 3 G5 1 F#5 4 A5 2 F#5 1 E5 1 D5 2 G5 2 F#5 3 D5 1 G5 2 F5 1 Eb5 1 E5 2 C#5 2')
AWAY = (24, 'D5 2 A4 2 Bb4 1 C5 1 D5 2 C5 2 A4 2 G4 4 Bb4 2 A4 1 G4 1 D4 4 E4 2 D4 2 C#4 4')


def voicings():
    """the violins, violas and cellos of each bar, each moving as little as it can"""
    was, out = [62, 57, 50], []
    for chord, _, top in HARMONY:
        tones, t = [NOTES[n] for n in CHORDS[chord].split()], note(top)
        near = lambda lo, hi: [n for n in range(lo, hi) if n % 12 in tones]
        best = min(
            ([a, b, c] for a in near(57, t) for b in near(52, a) for c in near(45, b)),
            key=lambda v: sum(abs(x - y) for x, y in zip(v, was)) + 9 * (3 - len({n % 12 for n in v + [t]})),
        )
        was = best
        out.append([t, *best])
    return out


VOICES = voicings()


class Part:
    """an instrument: its program, volume, and place from left (0) to right (127)"""

    def __init__(self, program, volume, pan, bank=0):
        self.setup, self.notes, self.swells = (program, volume, pan, bank), [], []

    def play(self, beat, beats, pitch, velocity, loose=0.012):
        self.notes.append((beat + random.gauss(0, loose), beats, pitch, max(1, min(127, int(velocity + random.gauss(0, 3))))))

    def melody(self, line, velocity, up=0):
        at, words = line[0] * 4, line[1].split()
        for pitch, beats in zip(words[::2], map(float, words[1::2])):
            self.play(at, beats * 1.02, note(pitch) + up, velocity)
            at += beats

    def swell(self, beat, beats, a, b):
        self.swells += [(beat + beats * i / 16, a + (b - a) * i / 16) for i in range(17)]


def bass(bar, octave=2):
    return NOTES[HARMONY[bar][1]] + 12 * (octave + 1)


# ---------- the layers
def calm():
    violins, seconds, violas, cellos, basses = Part(49, 84, 38), Part(49, 74, 52), Part(49, 80, 78), Part(49, 86, 92), Part(43, 92, 84)
    choir, harp, bells = Part(52, 84, 64), Part(46, 76, 30), Part(8, 100, 88)
    for i in range(BARS):
        at, loud, after = i * 4, SWELL[i], SWELL[(i + 1) % BARS]
        for part, pitch in zip((violins, seconds, violas, cellos), VOICES[i]):
            part.play(at, 4.25, pitch, 66)
            part.swell(at, 4, loud, after)
        for up in (0, 12):
            basses.play(at, 4.15, bass(i, 1) + up, 70 if up else 58)
        basses.swell(at, 4, loud + 8, after + 8)
        if i >= 4:
            for pitch in VOICES[i][:3]:
                choir.play(at, 4.3, pitch, 60)
            choir.swell(at, 4, loud - 6, after - 6)
        # the harp rolls up through the chord
        low = bass(i, 2)
        tones = [n for n in range(low, low + 40) if n % 12 in [NOTES[x] for x in CHORDS[HARMONY[i][0]].split()]]
        steps = [0, 2, 3, 4, 5, 6, 7, 5] if 8 <= i < 28 else [0, 2, 4, 6]
        for k, s in enumerate(steps):
            harp.play(at + k * 4 / len(steps), 3, tones[min(s, len(tones) - 1)], 30 + loud * 0.35 - k)
    for bar, line in ((1, 'D6 F6'), (3, 'A6 D6'), (6, 'F6 Bb6'), (27, 'G6 E6'), (29, 'D6 Bb5'), (31, 'E6 A6')):
        for k, pitch in enumerate(line.split()):
            bells.play(bar * 4 + 1 + k * 1.5, 3, note(pitch), 62)
    return [violins, seconds, violas, cellos, basses, choir, harp, bells]


def theme():
    horns, oboe, violins, far, low = Part(60, 96, 48), Part(68, 66, 74), Part(49, 116, 36), Part(60, 84, 70), Part(42, 84, 88)
    timpani = Part(47, 66, 70)
    far.melody(HORN_CALL, 52)
    horns.melody(THEME, 70)
    violins.melody(FULL, 84)
    horns.melody(FULL, 84, -12)
    oboe.melody(AWAY, 62)
    low.melody(AWAY, 56, -12)
    # a roll into the major, and one into the end of it
    for bar, beats, loud in ((17, 4, 62), (22, 4, 46)):
        for k in range(beats * 8):
            timpani.play(bar * 4 + k / 8, 0.3, note('A2') if bar == 17 else note('Eb2') + 12, 18 + loud * k / beats / 8)
    timpani.play(18 * 4, 3, note('D2'), 84)
    return [horns, oboe, violins, far, low, timpani]


OPEN = lambda i: (bass(i, 2), bass(i, 2) + 7)  # no thirds, so that the major has no joy in it


def pulse():
    cellos, basses, timpani, horns = Part(48, 98, 84), Part(45, 90, 92), Part(47, 92, 60), Part(60, 66, 44)
    for i in range(BARS):
        at, (root, fifth) = i * 4, OPEN(i)
        for k in range(8):
            cellos.play(at + k / 2, 0.24, fifth if k in (3, 6) else root, 92 if k in (0, 3, 6) else 64)
            if k % 2 == 0:
                basses.play(at + k / 2, 0.5, root - 12 if root > 40 else root, 88)
        # a heartbeat
        for beat, loud in ((0, 74), (0.5, 46), (2, 66), (2.5, 42)):
            timpani.play(at + beat, 0.8, root if root >= 38 else root + 12, loud)
        if i % 2:
            horns.play(at, 4, root + 12, 62)
            horns.swell(at, 3, 20, 100)
            horns.swell(at + 3, 1, 100, 30)
    return [cellos, basses, timpani, horns]


def drums():
    violas, violins, taiko, deep, snare = Part(48, 92, 74), Part(48, 78, 40), Part(116, 104, 58), Part(116, 100, 72, 8), Part(48, 104, 52, 128)
    for i in range(BARS):
        at, (root, fifth) = i * 4, OPEN(i)
        r, f, o = root + 12, fifth + 12, root + 24
        for k, pitch in enumerate([r, r, f, r, r, o, r, f, r, r, f, r, o, f, r + 1, r]):
            loud = 96 if k in (0, 3, 6, 10, 12) else 62
            violas.play(at + k / 4, 0.18, pitch, loud, 0.006)
            violins.play(at + k / 4, 0.18, pitch + 12, loud - 6, 0.006)
        for k, loud in {0: 112, 3: 78, 6: 96, 8: 70, 10: 92, 12: 104, 14: 74, 15: 80}.items():
            taiko.play(at + k / 4, 0.8, 48 if k in (0, 6, 12) else 55, loud, 0.006)
        deep.play(at, 2, 45, 112, 0.006)
        if i % 4 == 3:
            for k in range(8, 16):
                snare.play(at + k / 4, 0.2, 38, 40 + (k - 8) * 8, 0.004)
    return [violas, violins, taiko, deep, snare]


def brass():
    trombones, tuba, horns, trumpets = Part(57, 76, 78), Part(58, 76, 84), Part(60, 96, 42), Part(56, 86, 56)
    tremolo, cymbals = Part(44, 76, 46), Part(48, 112, 64, 128)
    for i in range(BARS):
        at, (root, fifth) = i * 4, OPEN(i)
        for beat, beats, loud in ((0, 0.7, 112), (1.5, 0.4, 96), (2.5, 1.3, 106)):
            trombones.play(at + beat, beats, root + 12, loud)
            trombones.play(at + beat, beats, fifth, loud)
            tuba.play(at + beat, beats, root, loud)
        # horns shout a rising half step in every other bar
        if i % 2 == 0:
            horns.play(at, 1.5, fifth + 12, 104)
            horns.play(at + 1.5, 2.5, fifth + 13, 112)
        else:
            horns.play(at, 3.5, fifth + 12, 100)
            for k, pitch in enumerate([root + 24, root + 24, root + 25, root + 24]):
                trumpets.play(at + 2 + [0, 0.25, 0.5, 1][k], 0.24 if k < 2 else 0.5, pitch, 98)
        # and high strings shiver on a half step
        for pitch in (fifth + 24, fifth + 25):
            tremolo.play(at, 4.05, pitch, 84)
        tremolo.swell(at, 4, 60 + i % 4 * 14, 74 + i % 4 * 14)
        if i % 4 == 0:
            cymbals.play(at, 4, 57 if i % 8 else 49, 92)
    return [trombones, tuba, horns, trumpets, tremolo, cymbals]


def hit():
    taiko, deep, timpani, kit = Part(116, 118, 56), Part(116, 118, 70, 8), Part(47, 112, 60), Part(48, 100, 64, 128)
    for part, pitch, loud in ((taiko, 43, 124), (deep, 40, 124), (timpani, 38, 118), (kit, 49, 108)):
        part.play(0.02, 4, pitch, loud, 0)
    return [taiko, deep, timpani, kit]


# how loud each is on average, in decibels, and how much of the hall is in it
LAYERS = {'calm': (calm, -23, 0.5), 'theme': (theme, -24, 0.55), 'pulse': (pulse, -24, 0.25), 'drums': (drums, -22, 0.22), 'brass': (brass, -21, 0.32), 'hit': (hit, -24, 0.45)}


# ---------- from notes to sound
def midi(parts, times):
    """all the parts, played a number of times over"""
    file, channel = mido.MidiFile(ticks_per_beat=TICKS), iter([0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15])
    for part in parts:
        program, volume, pan, bank = part.setup
        ch = 9 if bank == 128 else next(channel)
        events = [(0, 0, mido.Message('control_change', channel=ch, control=0, value=0 if bank == 128 else bank))]
        events += [(0, 1, mido.Message('program_change', channel=ch, program=program))]
        events += [(0, 2, mido.Message('control_change', channel=ch, control=c, value=v)) for c, v in ((7, volume), (10, pan), (11, 100))]
        for n in range(times):
            start = n * BARS * 4
            for beat, beats, pitch, velocity in part.notes:
                # it ends before the same key is played again, which it would cut short otherwise
                again = min((b for b, _, p, _ in part.notes if p == pitch and b > beat), default=99e9)
                on, off = max(0, start + beat), max(0, start + min(beat + beats, again - 0.02))
                events.append((on, 5, mido.Message('note_on', channel=ch, note=pitch, velocity=velocity)))
                events.append((off, 4, mido.Message('note_off', channel=ch, note=pitch)))
            events += [(start + b, 3, mido.Message('control_change', channel=ch, control=11, value=int(max(1, min(127, v))))) for b, v in part.swells]
        track, was = mido.MidiTrack([mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(BPM))]), 0
        for beat, _, message in sorted(events, key=lambda e: e[:2]):
            tick = round(beat * TICKS)
            track.append(message.copy(time=tick - was))
            was = tick
        file.tracks.append(track)
    return file


def hall():
    """the echo of a very large hall"""
    rng, n = np.random.default_rng(1), int(4.5 * RATE)
    t = np.arange(n) / RATE
    noise, room = rng.standard_normal((2, n)), 0
    for lo, hi, last in ((90, 400, 4.0), (400, 2000, 3.3), (2000, 7000, 1.7)):  # low notes ring the longest
        room = room + sosfilt(butter(2, (lo, hi), 'band', fs=RATE, output='sos'), noise) * 10 ** (-3 * t / last)
    room *= np.minimum(1, t / 0.05)
    room = np.concatenate([np.zeros((2, int(0.028 * RATE))), room], axis=1)
    return room / np.sqrt((room**2).sum(axis=1, keepdims=True))


ROOM = hall()


def render(name, parts):
    _, loud, wet = LAYERS[name]
    with tempfile.TemporaryDirectory() as tmp:
        midi(parts, 1 if name == 'hit' else 3).save(f'{tmp}/a.mid')
        run = ['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.5', '-r', str(RATE), '-O', 'float', '-T', 'raw', '-F', f'{tmp}/a.raw']
        subprocess.run([*run, FONT, f'{tmp}/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        dry = np.fromfile(f'{tmp}/a.raw', np.float32).reshape(-1, 2).T
    sound = sosfilt(butter(2, 28, 'high', fs=RATE, output='sos'), dry)
    sound = np.pad(sound, ((0, 0), (0, ROOM.shape[1])))
    sound += wet * np.stack([fftconvolve(sound[i], ROOM[i])[: sound.shape[1]] for i in (0, 1)])
    if name == 'hit':
        sound = sound[:, : 7 * RATE] * np.minimum(1, np.linspace(7, 0, 7 * RATE) / 3)
    else:  # the second time through starts with the echo of the first, so it joins up with itself
        sound = sound[:, LOOP - LEAD : 2 * LOOP + LEAD]
    return sound * 10 ** (loud / 20) / np.sqrt((sound**2).mean())


def save(name, sound):
    raw = (np.clip(sound, -1, 1).T * 32767).astype('<i2').tobytes()
    run = ['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-map_metadata', '-1']
    subprocess.run([*run, *([] if str(name).endswith('.wav') else ['-c:a', 'libmp3lame', '-q:a', '5']), str(name)], input=raw, check=True)


def walk(sounds):
    """what the game plays while danger goes 0, 0.3, 0.6, 1 and back to 0, for one loop"""
    at = lambda *points: np.interp(np.arange(LOOP) / RATE, *zip(*points))
    danger = at((0, 0), (40, 0), (44, 0.3), (58, 0.3), (59, 0.6), (74, 0.6), (75, 1), (90, 1), (110, 0), (120, 0))
    mix = 0
    for name, levels in MIX.items():
        mix = mix + sounds[name][:, LEAD : LEAD + LOOP] * np.interp(danger, *zip(*levels))
    start = 58 * RATE
    mix[:, start : start + sounds['hit'].shape[1]] += sounds['hit']
    return mix / np.abs(mix).max()


if __name__ == '__main__':
    random.seed(4)
    names = list(LAYERS)
    with ThreadPoolExecutor(3) as pool:
        sounds = dict(zip(names, pool.map(render, names, [LAYERS[n][0]() for n in names])))
        for name, s in sounds.items():
            print(f'{name:6} peak {np.abs(s).max():.2f}')
        list(pool.map(lambda n: save(OUT / f'{n}.mp3', sounds[n]), names))
        if len(sys.argv) > 1:
            save(sys.argv[1], walk(sounds))

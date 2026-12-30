"""The music, written out as notes and played by sampled instruments. It makes the MP3s in src/music/, which src/ui/music.ts plays.

    apt install fluidsynth musescore-general-soundfont ffmpeg && pip install mido numpy scipy
    python3 music/score.py
"""
import random
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import mido
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

FONT = '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'
OUT = Path(__file__).parent.parent / 'src/music'
RATE, BPM, TICKS = 48000, 60, 480
BAR = 4 * 60 / BPM  # seconds
LEAD = RATE  # an MP3 starts and ends a little off, so a second of a loop is repeated on both ends. LEAD in src/ui/music.ts is the same

NOTES = {n: i for i, n in enumerate('C C# D Eb E F F# G Ab A Bb B'.split())}
note = lambda n: NOTES[n[:-1]] + 12 * (int(n[-1]) + 1)
CHORDS = {'Dm': 'D F A', 'Bb': 'Bb D F', 'C': 'C E G', 'Gm': 'G Bb D', 'Asus': 'A D E', 'A': 'A C# E', 'F': 'F A C', 'Eb': 'Eb G Bb', 'D': 'D F# A'}

# The calm piece is four phrases with long rests between them, where only a faint bed of strings is left. Each has the bar it starts at,
# which REST in src/ui/music.ts goes by, and for every bar the chord, its bass, the top note of the strings, and how loud it is
CALM = 52  # bars
FAR = (1, [('Dm', 'D', 'A4', 66), ('Bb', 'D', 'Bb4', 74), ('Gm', 'D', 'Bb4', 76), ('Dm', 'D', 'A4', 66)])
NOBLE = (10, [('Dm', 'D', 'A4', 62), ('F', 'C', 'A4', 66), ('Bb', 'Bb', 'Bb4', 70), ('F', 'A', 'A4', 72),
             ('Gm', 'G', 'Bb4', 74), ('Dm', 'F', 'A4', 72), ('C', 'C', 'G4', 68), ('Dm', 'D', 'A4', 62)])
GRAND = (24, [('Bb', 'Bb', 'F5', 70), ('C', 'C', 'G5', 80), ('D', 'D', 'A5', 90), ('D', 'D', 'F#5', 86),
              ('Gm', 'Bb', 'G5', 82), ('D', 'A', 'F#5', 76), ('Gm', 'G', 'D5', 70), ('D', 'D', 'D5', 66)])
AWAY = (39, [('Dm', 'D', 'F4', 60), ('Bb', 'Bb', 'F4', 62), ('F', 'A', 'F4', 64), ('C', 'C', 'E4', 62), ('Gm', 'G', 'D4', 60), ('Dm', 'D', 'D4', 54)])

# melodies: notes and how many beats they last
NOBLE_TUNE = 'D4 2 A4 2 G4 1 F4 1 C4 2 D4 2 F4 1 Bb4 1 A4 4 Bb4 2 A4 1 G4 1 F4 2 A4 2 G4 2 F4 1 E4 1 D4 4'
GRAND_TUNE = 'D5 2 F5 2 E5 3 G5 1 F#5 4 A5 2 F#5 1 E5 1 D5 2 G5 2 F#5 3 D5 1 Bb4 2 A4 1 G4 1 A4 4'
AWAY_TUNE = 'D5 2 A4 2 Bb4 1 C5 1 D5 2 C5 2 A4 2 G4 4 Bb4 2 A4 1 G4 1 D4 4'


def voicings(bars):
    """the violins, violas and cellos of each bar, each moving as little as it can"""
    was, out = [62, 57, 50], []
    for chord, _, top, _ in bars:
        tones, t = [NOTES[n] for n in CHORDS[chord].split()], note(top)
        near = lambda lo, hi: [n for n in range(lo, hi) if n % 12 in tones]
        best = min(
            ([a, b, c] for a in near(55, t) for b in near(50, a) for c in near(43, b)),
            key=lambda v: sum(abs(x - y) for x, y in zip(v, was)) + 9 * (3 - len({n % 12 for n in v + [t]})),
        )
        was = best
        out.append([t, *best])
    return out


class Part:
    """an instrument: its program, volume, place from left (0) to right (127), and how far out of tune it is, in half steps"""

    def __init__(self, program, volume, pan, bank=0, off=0):
        self.setup, self.notes, self.swells = (program, volume, pan, bank, off), [], []

    def play(self, beat, beats, pitch, velocity, loose=0.012):
        self.notes.append((beat + random.gauss(0, loose), beats, pitch, max(1, min(127, int(velocity + random.gauss(0, 3))))))

    def melody(self, bar, tune, velocity, up=0):
        at, words = bar * 4, tune.split()
        self.swell(at, 7, 42, 112)  # it comes in from far away
        for pitch, beats in zip(words[::2], map(float, words[1::2])):
            self.play(at, beats * 1.02, note(pitch) + up, velocity)
            at += beats

    def swell(self, beat, beats, a, b):
        self.swells += [(beat + beats * i / 16, a + (b - a) * i / 16) for i in range(17)]


# ---------- the parts
def calm():
    violins, seconds, violas, cellos, basses = Part(49, 84, 38), Part(49, 74, 52), Part(49, 80, 78), Part(49, 86, 92), Part(43, 84, 84)
    choir, harp, bells = Part(52, 84, 64), Part(46, 80, 30), Part(8, 100, 88)
    # the tunes, all on strings
    middle, high, under = Part(49, 104, 70), Part(49, 100, 36), Part(49, 84, 80)
    for start, bars in (FAR, NOBLE, GRAND, AWAY):
        for i, ((_, low, _, loud), voices) in enumerate(zip(bars, voicings(bars))):
            at, first, last = (start + i) * 4, i == 0, i == len(bars) - 1
            # every phrase grows out of the rest before it, a bar early, and takes two bars to die away
            on, long = at - 4 if first else at, 4.2 + 4 * (first + last)
            for part, pitch in zip((violins, seconds, violas, cellos), voices):
                if bars is not NOBLE[1] or part is not violins:  # the violas have the tune nearly alone
                    part.play(on, long, pitch, 58 if first else 64)
            root = NOTES[low] + 36
            basses.play(on, long, root, 60)
            if bars is GRAND[1]:
                basses.play(on, long, root - 12, 60)
                for pitch in voices[:3]:
                    choir.play(on, long, pitch, 58)
                harp.play(at, 4, root, 62)
                harp.play(at + 1, 3, voices[2], 48)
                harp.play(at + 2, 2, voices[0], 50)
            for part in (violins, seconds, violas, cellos, basses, choir):
                if first:
                    part.swell(at - 4, 5, 8, loud)
                if last:
                    part.swell(at + 1, 7, loud, 4)
                else:
                    part.swell(at + 1.5, 2.5, loud, bars[i + 1][3])
    middle.melody(NOBLE[0], NOBLE_TUNE, 72)
    high.melody(GRAND[0], GRAND_TUNE, 80)
    under.melody(GRAND[0], GRAND_TUNE, 74, -12)
    high.melody(AWAY[0], AWAY_TUNE, 62)
    # a few notes alone in the rests
    for bar, part, line in ((7, bells, 'D6 A5'), (21, harp, 'D5 F5 A5'), (35, bells, 'A6 F#6'), (48, harp, 'A4 D5')):
        for k, pitch in enumerate(line.split()):
            part.play(bar * 4 + k * 1.5, 4, note(pitch), 54)
    # the bed never stops. Two halves of it take turns, so that no note is heard to begin
    beds = [Part(49, 70, 44), Part(49, 70, 84)]
    for i in range(0, CALM, 4):
        bed = beds[i // 4 % 2]
        for pitch in ('D2', 'A2', 'D3', 'A3') if i // 4 % 2 else ('D2', 'D3', 'E3', 'A3'):
            bed.play(i * 4, 23, note(pitch), 44)
        bed.swell(i * 4, 8, 6, 88)
        bed.swell(i * 4 + 14, 9, 88, 6)
    return [violins, seconds, violas, cellos, basses, choir, harp, bells, middle, high, under, *beds]


def endless(beds, pitches, bars, velocity):
    """notes that never stop. Two halves take turns, so that none is heard to begin"""
    half = bars * 2  # beats
    for i, bed in enumerate(beds):
        for pitch in pitches:
            bed.play(i * half, half + 8, note(pitch), velocity)
        # one fades in as the other fades out, and together they are always as loud. A swell is the fourth root of power
        for k in range(33):
            bed.swells += [(i * half + k / 4, 110 * (k / 32) ** 0.25), (i * half + half + k / 4, 110 * (1 - k / 32) ** 0.25)]
    return beds


def hum():
    """what is left under a fight when the orchestra is gone"""
    return endless([Part(43, 90, 54), Part(43, 90, 74)], ['D1', 'A1', 'D2'], 8, 66)


def ring():
    """ears that ring. The game makes it louder until a fight is decided"""
    strings = endless([Part(49, 110, 40, off=-0.06), Part(49, 110, 88, off=0.07)], ['A5', 'A6', 'E7'], 8, 90)
    return strings + endless([Part(92, 90, 60), Part(92, 90, 68)], ['A5', 'A6', 'E7'], 8, 90)


# single notes and hits, which the game plays in time
def heart():
    drum, timpani = Part(116, 120, 64, 8), Part(47, 100, 64)
    for at, loud in ((0.05, 1), (0.32, 0.7)):
        drum.play(at, 0.5, 40 if loud == 1 else 43, 104 * loud, 0)
        timpani.play(at, 0.4, note('D2'), 70 * loud, 0)
    return [drum, timpani]


def piano():
    low, bow = Part(0, 120, 60, 8), Part(43, 70, 70)
    low.play(0.05, 1.5, note('D1'), 84, 0)
    low.play(0.05, 1.5, note('D2'), 96, 0)
    bow.play(0.05, 0.2, note('D2'), 70, 0)
    return [low, bow]


def tick(loud=84, wood=76):
    """one tick of a clock, on plucked strings"""
    plucked, under, block = Part(45, 110, 50), Part(45, 90, 80), Part(115, 84, 64)
    plucked.play(0.05, 0.1, note('D5'), loud, 0)
    under.play(0.05, 0.1, note('D4'), 70, 0)
    block.play(0.05, 0.1, wood, 52, 0)
    return [plucked, under, block]


def tock():
    return tick(70, 72)


def home():
    """the chord that the clock ends on when there is no fight after all"""
    harp, strings, basses = Part(46, 100, 40), Part(49, 90, 70), Part(43, 80, 64)
    for i, pitch in enumerate(('D3', 'A3', 'D4', 'F#4', 'A4', 'D5')):
        harp.play(0.05 + i * 0.09, 4, note(pitch), 74 - i * 4, 0)
    for pitch in ('D3', 'A3', 'D4', 'F#4'):
        strings.play(0.05, 4.5, note(pitch), 60, 0)
    basses.play(0.05, 4.5, note('D2'), 60, 0)
    for part in (strings, basses):
        part.swell(0, 1.2, 25, 95)
        part.swell(1.3, 4, 95, 8)
    return [harp, strings, basses]


# how many bars it loops over, or 0 for a single hit, how loud it is on average, in decibels, how much of the hall is in it, what is cut off
# above, and for a hit how many seconds it lasts. The game adds the hall to those that have none
PARTS = {
    'calm': (calm, CALM, -25, 0.6, 16000, 0),
    'hum': (hum, 8, -30, 0.5, 500, 0),
    'ring': (ring, 8, -17.4, 0, 16000, 0),
    'heart': (heart, 0, -22.2, 0, 800, 1.5),
    'piano': (piano, 0, -30.7, 0, 4500, 2.6),
    'tick': (tick, 0, -32, 0, 16000, 0.9),
    'tock': (tock, 0, -33, 0, 16000, 0.9),
    'home': (home, 0, -30, 0, 16000, 6),
}


# ---------- from notes to sound
def midi(parts, times, bars):
    """all the parts, played a number of times over"""
    file, channel = mido.MidiFile(ticks_per_beat=TICKS), iter([0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15])
    for part in parts:
        program, volume, pan, bank, off = part.setup
        ch = 9 if bank == 128 else next(channel)
        events = [(0, 0, mido.Message('control_change', channel=ch, control=0, value=0 if bank == 128 else bank))]
        events += [(0, 1, mido.Message('program_change', channel=ch, program=program))]
        events += [(0, 2, mido.Message('control_change', channel=ch, control=c, value=v)) for c, v in ((7, volume), (10, pan), (11, 100))]
        events += [(0, 2, mido.Message('pitchwheel', channel=ch, pitch=int(off * 4096)))]
        for n in range(times):
            start = n * bars * 4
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
    _, bars, loud, wet, top, length = PARTS[name]
    loop = int(bars * BAR * RATE)
    with tempfile.TemporaryDirectory() as tmp:
        midi(parts, 3 if bars else 1, bars).save(f'{tmp}/a.mid')
        run = ['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.5', '-r', str(RATE), '-O', 'float', '-T', 'raw', '-F', f'{tmp}/a.raw']
        subprocess.run([*run, FONT, f'{tmp}/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        dry = np.fromfile(f'{tmp}/a.raw', np.float32).reshape(-1, 2).T
    sound = sosfilt(butter(2, 28, 'high', fs=RATE, output='sos'), dry)
    sound = sosfilt(butter(2, top, 'low', fs=RATE, output='sos'), sound)
    sound = np.pad(sound, ((0, 0), (0, ROOM.shape[1])))
    sound += wet * np.stack([fftconvolve(sound[i], ROOM[i])[: sound.shape[1]] for i in (0, 1)])
    if bars:  # the second time through starts with the echo of the first, so it joins up with itself
        sound = sound[:, loop - LEAD : 2 * loop + LEAD]
    else:
        t = np.arange(int(length * RATE)) / RATE
        sound = sound[:, : len(t)] * np.clip((length - t) / 0.3, 0, 1)
        if name == 'heart':  # a rush of blood
            rush = sosfilt(butter(2, (180, 1100), 'band', fs=RATE, output='sos'), np.random.default_rng(2).standard_normal(sound.shape))
            u = np.clip((t - 0.05) / 0.95, 0, 1)
            rush *= np.sin(np.pi * u) ** 2 * np.exp(-2.2 * u)
            sound += rush * 0.2 * np.abs(sound).max() / np.abs(rush).max()
    return sound * 10 ** (loud / 20) / np.sqrt((sound**2).mean())


def save(name, sound):
    raw = (np.clip(sound, -1, 1).T * 32767).astype('<i2').tobytes()
    run = ['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-map_metadata', '-1']
    subprocess.run([*run, *([] if str(name).endswith('.wav') else ['-c:a', 'libmp3lame', '-q:a', '5']), str(name)], input=raw, check=True)


if __name__ == '__main__':
    random.seed(4)
    names = list(PARTS)
    with ThreadPoolExecutor(3) as pool:
        sounds = dict(zip(names, pool.map(render, names, [PARTS[n][0]() for n in names])))
        for name, s in sounds.items():
            print(f'{name:6} peak {np.abs(s).max():.2f}')
        list(pool.map(lambda n: save(OUT / f'{n}.mp3', sounds[n]), names))
    save(OUT / 'hall.mp3', ROOM)

"""Makes the small videos and songs the tests use (needs ffmpeg and numpy). Files land in tests/media."""
import math, pathlib, random, struct, subprocess, wave
import numpy as np
OUT = pathlib.Path(__file__).parent / 'media'
OUT.mkdir(exist_ok=True)
(pathlib.Path(__file__).parent / 'out').mkdir(exist_ok=True)

def ff(*a): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *a], check=True)

ff('-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=30:d=8', '-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', str(OUT / 'clip_a.mp4'))
ff('-f', 'lavfi', '-i', 'smptebars=s=1280x720:r=30:d=6', '-f', 'lavfi', '-i', 'sine=f=880:r=44100:d=6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', str(OUT / 'clip_b.mov'))
ff('-f', 'lavfi', '-i', 'sine=f=1000:r=48000:d=3', '-ac', '2', str(OUT / 'tone.wav'))

def action(name, hits, dur, ground, box):
    """a box that rests, then rushes to the other side in the 0.35 s before each hit"""
    W, H = 360, 640
    p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '30', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '15', str(OUT / f'{name}.mp4')], stdin=subprocess.PIPE)
    base = np.zeros((H, W, 3), np.uint8); base[:] = ground; base[::40] = [c // 2 for c in ground]
    for i in range(dur * 30):
        t, pos = i / 30, 0
        for k, at in enumerate(hits):
            if t >= at: pos = (k + 1) % 2
            elif t > at - 0.35: pos = (k % 2) + ((k + 1) % 2 - k % 2) * ((t - (at - 0.35)) / 0.35) ** 2; break
            else: pos = k % 2; break
        f = base.copy(); x = int(10 + pos * 190); f[200:420, x:x + 150] = box; f[20:40, (i * 2) % 340:(i * 2) % 340 + 12] = 255
        p.stdin.write(f.tobytes())
    p.stdin.close(); p.wait()

action('act1', [2.0, 5.2, 8.7, 12.1, 15.6, 18.4], 21, (60, 90, 140), (240, 200, 40))
action('act2', [1.5, 4.4, 7.9, 11.0, 14.3], 17, (120, 60, 60), (60, 230, 120))
action('act3', [3.1, 6.6, 9.9], 13, (40, 110, 70), (250, 250, 250))

# a song at 124 BPM: eight quiet bars, then the drop
sr, per, D = 44100, 60 / 124, 64
drop = 32 * per; random.seed(1); a = [0.0] * (D * sr); b = 0
while b * per < D - 0.5:
    t0 = b * per + 0.013; loud = 1.0 if t0 >= drop - 0.01 else 0.35; s = int(t0 * sr); amp = (0.8 if b % 4 == 0 else 0.55) * loud
    for i in range(int(0.16 * sr)): a[s + i] += amp * math.sin(2 * math.pi * (55 + 90 * math.exp(-i / sr * 40)) * i / sr) * math.exp(-i / sr * 18)
    if loud == 1.0 or b % 2:
        s2 = int((t0 + per / 2) * sr)
        for i in range(int(0.04 * sr)): a[s2 + i] += 0.18 * loud * (random.random() * 2 - 1) * math.exp(-i / sr * 90)
    b += 1
for i in range(len(a)): t = i / sr; a[i] += (0.16 if t >= drop else 0.05) * math.sin(2 * math.pi * 220 * t) * (1 if t >= drop else 0.6)
with wave.open(str(OUT / 'drop.wav'), 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x * 0.8)) * 32000)) for x in a))
print('media ready')

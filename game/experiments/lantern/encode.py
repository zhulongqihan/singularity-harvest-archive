"""Stream the browser's unedited PNG frames and Web Audio track into an MP4."""
from array import array
from fractions import Fraction
from hashlib import sha256
from pathlib import Path
import json
import math
import sys

import av


BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[1]
WORK = ROOT / 'output' / 'lantern' / 'film' / 'render'
SOURCE = WORK / 'video.mp4'
TARGET = BASE / 'evidence' / '临江四夜.mp4'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def frames(stream):
    # Length-delimited, so lossless frames do not need a multi-GB cache.
    while prefix := stream.read(4):
        assert len(prefix) == 4
        size = int.from_bytes(prefix, 'little')
        assert 0 < size < 12_000_000
        data = stream.read(size)
        assert len(data) == size and data.startswith(b'\x89PNG\r\n\x1a\n')
        yield data


def encode_video(meta, buffers, dest):
    fps = meta['fps']
    decoder = av.CodecContext.create('png', 'r')
    formatter = av.video.reformatter.VideoReformatter()
    with av.open(str(dest), 'w') as out:
        v = out.add_stream('libx264', rate=fps)
        v.width, v.height = meta['width'], meta['height']
        v.pix_fmt = 'yuv420p'
        v.codec_context.colorspace = v.codec_context.color_range = 1
        v.codec_context.color_primaries = v.codec_context.color_trc = 1
        v.options = {'crf': '16', 'preset': 'medium', 'tune': 'animation',
                     'threads': '4', 'g': str(fps * 2)}
        for j, png in enumerate(buffers):
            # Chromium emits independent PNGs. A bare packet is interpreted
            # by libav's PNG decoder as a delta from the preceding picture.
            picture = av.Packet(png)
            picture.is_keyframe = True
            original, = decoder.decode(picture)
            assert (original.width, original.height) == (v.width, v.height)
            frame = formatter.reformat(original, format=v.pix_fmt, dst_colorspace='ITU709',
                                       src_color_range='JPEG', dst_color_range='MPEG',
                                       dst_color_trc=1, dst_color_primaries=1, threads=1)
            frame.pict_type = av.video.frame.PictureType.NONE
            frame.pts, frame.time_base = j, Fraction(1, fps)
            for packet in v.encode(frame):
                out.mux(packet)
        for packet in v.encode(None):
            out.mux(packet)


def audio(meta, pcm, stream):
    rate = meta['rate']
    for pos in range(0, len(pcm), 1024):
        block = pcm[pos:pos + 1024]
        f = av.AudioFrame(format='fltp', layout='mono', samples=len(block))
        f.sample_rate = rate
        f.pts, f.time_base = pos, Fraction(1, rate)
        f.planes[0].update(block.tobytes())
        yield from stream.encode(f)
    yield from stream.encode(None)


def combine(meta, src, pcm, dest):
    # Adjust gain uniformly, taper the ambient tail. No added sound sources.
    gain = min(4, .82 / max(abs(x) for x in pcm))
    fade = int(.38 * meta['rate'])
    for i, sample in enumerate(pcm):
        t = min(1, (len(pcm) - i) / fade)
        pcm[i] = sample * gain * t * t * (3 - 2*t)
    with av.open(str(src)) as video, av.open(str(dest), 'w', options={'movflags': '+faststart'}) as out:
        original = video.streams.video[0]
        assert original.frames == meta['frames']
        v = out.add_stream_from_template(original)
        a = out.add_stream('aac', rate=meta['rate'])
        a.layout, a.bit_rate = 'mono', 160000
        out.metadata['title'] = '奇点收割 · 末班渡 ｜ 临江四夜'
        samples = audio(meta, pcm, a)
        sound = next(samples)
        for packet in video.demux(original):
            if packet.dts is None:
                continue
            while sound is not None and sound.dts * sound.time_base <= packet.dts * packet.time_base:
                out.mux(sound)
                sound = next(samples, None)
            packet.stream = v
            out.mux(packet)
        if sound is not None:
            out.mux(sound)
            for packet in samples:
                out.mux(packet)
    return gain


def sample_psnr(frame, shot):
    """Compare sparse luma samples from the decoded movie and the actual browser PNG."""
    path = WORK / (shot['name'] + '.png')
    assert digest(path) == shot['sha256']
    picture, = av.CodecContext.create('png', 'r').decode(av.Packet(path.read_bytes()))
    ref = picture.reformat(format='yuv420p', dst_colorspace='ITU709', src_color_range='JPEG',
                           dst_color_range='MPEG', threads=1)
    expected, actual = ref.planes[0], frame.planes[0]
    left, right = memoryview(expected), memoryview(actual)
    errors = [(left[y * expected.line_size + x] - right[y * actual.line_size + x])**2
              for y in range(3, frame.height, 11) for x in range(4, frame.width, 11)]
    return round(10 * math.log10(255**2 * len(errors) / max(1, sum(errors))), 2)


def check(meta, path):
    fps, rate, frames = meta['fps'], meta['rate'], meta['frames']
    samples = {s['frame']: s for s in meta.get('samples', [])}
    fidelity = {}
    with av.open(str(path)) as source:
        v = source.streams.video[0]
        assert len(source.streams) == 2 and v.codec.name == 'h264'
        assert (v.width, v.height, v.average_rate) == (meta['width'], meta['height'], fps)
        assert v.duration * v.time_base == Fraction(frames, fps)
        timestamps = []
        keys = 0
        for frame in source.decode(video=0):
            assert frame.format.name == 'yuv420p'
            assert frame.colorspace == 1
            if shot := samples.get(len(timestamps)):
                fidelity[shot['name']] = sample_psnr(frame, shot)
            timestamps.append(frame.pts * frame.time_base * fps)
            keys += int(frame.key_frame)
        assert timestamps == list(range(frames))
        assert len(fidelity) == len(samples) and all(x >= 32 for x in fidelity.values()), fidelity
    with av.open(str(path)) as source:
        a = source.streams.audio[0]
        assert (a.codec.name, a.rate, a.channels) == ('aac', rate, 1)
        total, peak, energy = 0, 0, 0
        for frame in source.decode(audio=0):
            assert frame.format.name == 'fltp'
            assert frame.pts * frame.time_base * rate == total
            block = array('f', bytes(frame.planes[0])[:frame.samples * 4])
            total += len(block)
            peak = max(peak, max(abs(s) for s in block))
            energy += sum(s*s for s in block)
        assert 0 <= total - frames * rate // fps < 1024
        assert .04 < peak < .99 and energy > 1
    return {'decodedFrames': len(timestamps), 'keyframes': keys, 'decodedSamples': total,
            'sampledLumaPSNR': fidelity,
            'peak': peak, 'rmsDb': 10 * math.log10(energy / total), 'sha256': digest(path),
            'bytes': path.stat().st_size}


def finish():
    meta = read(WORK / 'clip.json')
    assert meta['mode'] == 'render' and meta['htmlSha256'] == read(WORK / 'source.json')['htmlSha256']
    origin = Path(meta['file'])
    assert digest(origin) == meta['htmlSha256']
    pcm = array('f', (WORK / 'sfx.f32').read_bytes())
    assert len(pcm) == meta['frames'] * meta['rate'] // meta['fps']
    result = WORK / 'movie.mp4'
    gain = combine(meta, SOURCE, pcm, result)
    report = dict(check(meta, result), htmlSha256=meta['htmlSha256'], gain=gain)
    record = WORK / 'verified.json'
    if origin.resolve() == (ROOT / 'release' / 'index.html').resolve():
        assert digest(origin) == meta['htmlSha256']
        if TARGET.exists():
            assert digest(TARGET) in (report['sha256'], read(record)['sha256'] if record.exists() else None)
        TARGET.parent.mkdir(parents=True, exist_ok=True)
        result.replace(TARGET)
        assert digest(TARGET) == report['sha256']
    record.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print('Verified', report)


if __name__ == '__main__':
    if sys.argv[1] == 'video':
        encode_video(read(WORK / 'source.json'), frames(sys.stdin.buffer), SOURCE)
    elif sys.argv[1] == 'finish':
        finish()
    else:
        raise ValueError('Use film.mjs to start a recording')

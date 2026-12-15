"""Reproduce the numeric study with a local copy of the video-only reference stream.

Run with Python 3.12, NumPy and FFmpeg 9.1. No network calls or image outputs.
"""
import argparse
import csv
import hashlib
import json
from fractions import Fraction
from pathlib import Path
import subprocess
import tempfile

import numpy as np


METRICS = (
    'minute_index,first_pts,last_pts,first_frame_0based,last_frame_0based,'
    'decoded_frames,pairs_ending_in_minute,identical_luma_pairs,'
    'pairs_over_half_pixels_change_gt8,median_abs_luma_delta,p95_abs_luma_delta,'
    'peak_abs_luma_delta,peak_pair_end_pts'
).split(',')


def measure(source, stats):
    """Stream all frames and carry the previous sample across batch boundaries."""
    width, height, batch = 160, 90, 180
    cmd = [
        'ffmpeg', '-nostdin', '-loglevel', 'error', '-xerror', '-filter_threads', '1',
        '-i', str(source), '-map', '0:v:0', '-an',
        '-vf', 'scale=160:90:flags=bilinear,format=gray', '-threads', '1',
        '-fps_mode', 'passthrough', '-enc_time_base', 'demux',
        '-stats_enc_pre', str(stats), '-stats_enc_pre_fmt', '{n} {pts} {ptsi}',
        '-f', 'rawvideo', '-',
    ]
    means, fractions, previous = [], [], None
    with subprocess.Popen(cmd, stdout=subprocess.PIPE) as proc:
        while data := proc.stdout.read(batch * width * height):
            pixels = np.frombuffer(data, dtype=np.uint8).reshape(-1, height, width)
            values = np.empty((len(pixels)+1, height, width), dtype=np.int16)
            values[0] = previous if previous is not None else pixels[0]
            values[1:] = pixels
            previous = pixels[-1].copy()
            delta = np.abs(np.diff(values, axis=0))
            means.append(delta.mean(axis=(1, 2), dtype=np.float32))
            fractions.append((delta > 8).mean(axis=(1, 2), dtype=np.float32))
        if proc.wait():
            raise RuntimeError('Video decoding failed')
    idx, pts, source_pts = np.loadtxt(stats, dtype=np.int64, ndmin=2).T
    mad, changed = np.concatenate(means), np.concatenate(fractions)
    if len(mad) < 2 or len(mad) != len(idx) or not np.array_equal(idx, np.arange(len(idx))):
        raise ValueError('Missing frame or presentation timestamp')
    if not np.array_equal(pts, source_pts) or not np.all(np.diff(pts) > 0):
        raise ValueError('Timestamp changed or went backwards')
    mad[0] = changed[0] = np.nan
    return pts, mad, changed


def validate_timing(source, pts):
    probe = ['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries']
    packets = subprocess.check_output([*probe, 'packet=pts', '-of', 'csv=p=0', str(source)])
    # The AVC stream uses B-frames. Its packet order differs from presentation order.
    times = np.fromstring(packets, dtype=np.int64, sep='\n')
    times.sort()
    if not np.array_equal(times, pts):
        raise ValueError('Packet timestamps differ from decoded timestamps')
    stamp = subprocess.check_output([*probe, 'stream=time_base', '-of', 'csv=p=0', str(source)])
    return Fraction(stamp.decode().strip())


def rows(pts, mad, changed, unit):
    def timestamp(i):
        rounded = round(int(pts[i]) * unit * 1000)
        t, ms = divmod(rounded, 1000)
        return f'{t//3600:02d}:{t//60%60:02d}:{t%60:02d}.{ms:03d}'

    for minute in range(int(int(pts[-1]) * unit // 60) + 1):
        first = int(np.searchsorted(pts, float(minute * 60 / unit)))
        stop = int(np.searchsorted(pts, float((minute + 1) * 60 / unit)))
        start = max(first, 1)
        if stop <= start:
            continue
        pairs = mad[start:stop]
        peak = start + np.argmax(pairs)
        yield [
            minute, timestamp(first), timestamp(stop - 1), first, stop - 1, stop-first, len(pairs),
            (pairs == 0).sum(), (changed[start:stop] > .5).sum(),
            f'{np.median(pairs):.4f}', f'{np.percentile(pairs, 95):.4f}', f'{mad[peak]:.4f}',
            timestamp(peak),
        ]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('video', type=Path)
    parser.add_argument('output_csv', type=Path)
    parser.add_argument('--verify', type=Path, help='Compare source and trace digests with a scan JSON file')
    args = parser.parse_args()
    if args.output_csv.exists():
        parser.error('Choose a fresh output path')
    source = args.video.resolve(strict=True)
    with source.open('rb') as f:
        file_hash = hashlib.file_digest(f, 'sha256').hexdigest()
    record = json.loads(args.verify.read_text()) if args.verify else None
    if record and record['source']['sha256'] != file_hash:
        parser.error('Source differs from the recorded rendition')
    with tempfile.TemporaryDirectory() as scratch:
        pts, mad, changed = measure(source, Path(scratch) / 'frames.pts')
    unit = validate_timing(source, pts)
    validation = {
        'decoded_frames': len(pts),
        'pairs': len(pts) - 1,
        'pts_sha256_int64le': hashlib.sha256(pts.astype('<i8').tobytes()).hexdigest(),
        'pair_mean_absolute_luma_delta_sha256_float32le':
            hashlib.sha256(mad[1:].astype('<f4').tobytes()).hexdigest(),
    }
    with args.output_csv.open('x', newline='') as f:
        writer = csv.writer(f, lineterminator='\n')
        writer.writerow(METRICS)
        writer.writerows(rows(pts, mad, changed, unit))
    print(json.dumps(validation, indent=2))
    if record:
        for key, value in validation.items():
            if record['validation'][key] != value:
                raise ValueError('Mismatch in '+key)


if __name__ == '__main__':
    main()

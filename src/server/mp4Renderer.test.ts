import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { renderMp4WithFfmpeg, unpackFrameStream } from './mp4Renderer';

test('unpackFrameStream parses length-prefixed frames and rejects truncated streams', () => {
  const f1 = Buffer.from([1, 2, 3, 4]);
  const f2 = Buffer.from([5, 6]);
  const packet = Buffer.alloc(4 + f1.length + 4 + f2.length);
  packet.writeUInt32BE(f1.length, 0);
  f1.copy(packet, 4);
  packet.writeUInt32BE(f2.length, 4 + f1.length);
  f2.copy(packet, 8 + f1.length);

  const unpacked = unpackFrameStream(packet);
  assert.equal(unpacked.length, 2);
  assert.deepEqual(unpacked[0], f1);
  assert.deepEqual(unpacked[1], f2);

  assert.throws(() => unpackFrameStream(packet.subarray(0, packet.length - 1)));
});

test('renderMp4WithFfmpeg produces valid MP4 video from JPEG frame stream', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mp4-test-'));
  try {
    const jpgPath = path.join(tmp, 'sample.jpg');
    execFileSync('ffmpeg', [
      '-y',
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=c=0x10B981:s=320x180:d=0.04',
      '-frames:v',
      '1',
      jpgPath,
    ]);
    const jpg = fs.readFileSync(jpgPath);
    const frameCount = 6;
    const packet = Buffer.alloc(frameCount * (4 + jpg.length));
    for (let i = 0; i < frameCount; i++) {
      const off = i * (4 + jpg.length);
      packet.writeUInt32BE(jpg.length, off);
      jpg.copy(packet, off + 4);
    }

    const mp4 = await renderMp4WithFfmpeg({
      projectId: 'simu',
      packedFrames: packet,
      fps: 24,
      audioTracks: [],
    });

    assert.ok(mp4.length > 500);
    assert.ok(mp4.subarray(4, 8).toString('ascii') === 'ftyp');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('createStreamingMp4Session streams chunked JPEG batches to FFmpeg pipe and produces valid MP4', async () => {
  const { createStreamingMp4Session } = await import('./mp4Renderer');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mp4-stream-test-'));
  try {
    const jpgPath = path.join(tmp, 'sample.jpg');
    execFileSync('ffmpeg', [
      '-y',
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=c=0x2563EB:s=320x180:d=0.04',
      '-frames:v',
      '1',
      jpgPath,
    ]);
    const jpg = fs.readFileSync(jpgPath);
    const makeBatch = (count: number) => {
      const packet = Buffer.alloc(count * (4 + jpg.length));
      for (let i = 0; i < count; i++) {
        const off = i * (4 + jpg.length);
        packet.writeUInt32BE(jpg.length, off);
        jpg.copy(packet, off + 4);
      }
      return packet;
    };

    const session = createStreamingMp4Session({
      projectId: 'simu',
      fps: 30,
      audioTracks: [],
      totalFrames: 8,
    });

    await session.writeChunk(makeBatch(4));
    await session.writeChunk(makeBatch(4));
    assert.equal(session.framesWritten, 8);

    const mp4 = await session.finish();
    assert.ok(mp4.length > 500);
    assert.equal(mp4.subarray(4, 8).toString('ascii'), 'ftyp');

    const outPath = path.join(tmp, 'stream-out.mp4');
    fs.writeFileSync(outPath, mp4);
    const probeJson = execFileSync('ffprobe', [
      '-v',
      'error',
      '-count_frames',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=nb_read_frames,r_frame_rate,avg_frame_rate:format=duration',
      '-of',
      'json',
      outPath,
    ]).toString('utf8');
    const probe = JSON.parse(probeJson);
    assert.equal(Number(probe.streams[0].nb_read_frames), 8);
    assert.equal(probe.streams[0].r_frame_rate, '30/1');
    assert.ok(Math.abs(Number(probe.format.duration) - 8 / 30) < 0.05);

    const incompleteSession = createStreamingMp4Session({
      projectId: 'simu',
      fps: 30,
      audioTracks: [],
      totalFrames: 10,
    });
    await incompleteSession.writeChunk(makeBatch(4));
    await assert.rejects(() => incompleteSession.finish(), /Conteo de fotogramas incompleto/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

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

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  clock,
  framePlan,
  isWall,
  parseVtt,
  pickCaption,
  report,
  seconds,
  splitLoops,
  stripBand,
  stripRows,
  upright,
  visibleText,
} from './read.ts';

test('times go both ways and bad ones are refused', () => {
  assert.equal(seconds('1:02:03'), 3723);
  assert.equal(seconds('90'), 90);
  assert.equal(clock(3723.9), '1:02:03');
  assert.equal(clock(59), '00:59');
  assert.throws(() => seconds('1m30'), /not a time/);
});

test('scrolling captions keep each line once', () => {
  const vtt = `WEBVTT
Kind: captions

00:00:01.000 --> 00:00:03.000 align:start
hello<00:00:01.500><c> there</c>

00:00:03.000 --> 00:00:05.000
hello there
Tom &amp; Ann&#39;s 3 &lt; 5

NOTE a comment
`;

  assert.deepEqual(parseVtt(vtt), [
    { at: 1, text: 'hello there' },
    { at: 3, text: "Tom & Ann's 3 < 5" },
  ]);
});

test('captions prefer a person, then the spoken language, never a silent translation', () => {
  const track = [{}];
  const auto = { af: track, en: track, 'th-orig': track, th: track };

  assert.deepEqual(pickCaption({ subtitles: { ar: track, 'en-US': track }, language: 'en' }), {
    code: 'en-US',
    auto: false,
  });
  assert.deepEqual(pickCaption({ automatic_captions: auto }), { code: 'th-orig', auto: true });
  assert.deepEqual(pickCaption({ automatic_captions: auto }, 'en'), { code: 'en', auto: true });
  assert.equal(pickCaption({ subtitles: { ar: track } }, 'th'), null);
  assert.equal(pickCaption({ subtitles: { live_chat: track } }), null);
});

test('a wall is a short page, not an article about walls', () => {
  assert.equal(isWall('Reddit - Prove your humanity. Complete the challenge below'), true);
  assert.equal(isWall('Just a moment...'), true);
  assert.equal(isWall(`Why sites say "prove your humanity" ${'word '.repeat(300)}`), false);
});

test('page text keeps the title and the description and drops code', () => {
  const html = `<html><head><title>A &amp; B</title>
    <meta content="Short text" property="og:description"></head>
    <body><script>const no = 1</script><div>First</div><div>First</div><p>Second <b>bold</b></p></body>`;

  assert.equal(visibleText(html), 'A & B\n\nShort text\n\nFirst\nSecond bold');
});

test('frames cover short and long videos within the limit', () => {
  assert.deepEqual(framePlan(6), { step: 1.5, count: 4 });
  assert.deepEqual(framePlan(36), { step: 3, count: 12 });
  assert.deepEqual(framePlan(600), { step: 15, count: 40 });
});

test('a strip is a band of the picture height', () => {
  assert.deepEqual(stripBand('76-84'), { top: 0.76, height: 0.08 });
  assert.deepEqual(stripBand('0-100'), { top: 0, height: 1 });
  assert.throws(() => stripBand('84-76'), /not a strip/);
  assert.throws(() => stripBand('80-120'), /not a strip/);
  assert.throws(() => stripBand('bottom'), /not a strip/);
});

test('a sheet of tall strips has fewer rows', () => {
  assert.equal(stripRows({ width: 640, height: 480 }, 0.18), 20);
  assert.equal(stripRows({ width: 1080, height: 1920 }, 0.2), 8);
  assert.equal(stripRows({ width: 1080, height: 1920 }, 1), 1);
  assert.equal(stripRows({}, 0.2), 20);
});

test('a video turned by its metadata has the size that people see', () => {
  const stored = { width: 1920, height: 1080 };
  const seen = { width: 1080, height: 1920 };

  assert.deepEqual(upright({ ...stored, side_data_list: [{}, { rotation: 90 }] }), seen);
  assert.deepEqual(upright({ ...stored, side_data_list: [{ rotation: -90 }] }), seen);
  assert.deepEqual(upright({ ...stored, side_data_list: [{ rotation: 180 }] }), stored);
  assert.deepEqual(upright(stored), stored);
});

const said = (at: number, end: number, text: string, ratio: number) => ({ at, end, text, ratio });

test('speech that repeats itself is cut and its time is kept', () => {
  const thai = said(30, 34, 'เรามีเรือฟริเกต', 4.58);
  const last = said(60, 62, 'จบ', 1.7);

  const { lines, loops } = splitLoops([
    said(0, 10, 'วาวาวา', 23.9),
    said(10, 25, 'วาวาวา', 23.9),
    thai,
    said(40, 55, 'ฮ่าฮ่า', 8.3),
    last,
  ]);

  assert.deepEqual(lines, [thai, last]);
  assert.deepEqual(loops, [
    { at: 0, end: 25 },
    { at: 40, end: 55 },
  ]);
});

test('the report names what was not read', () => {
  assert.equal(
    report([{ state: 'NOT READ', what: 'comments', note: '8 on the post' }]),
    'NOT READ  comments: 8 on the post',
  );
});

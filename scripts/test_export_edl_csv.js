/**
 * Test suite for CMX 3600 EDL & Extended CSV Export
 */
const assert = require('assert');
const fs = require('fs');

// Verify style.css contains necessary CSS rules
const styleCss = fs.readFileSync('style.css', 'utf8');
assert(styleCss.includes('.edit-fps-control'), 'style.css should have .edit-fps-control');
assert(styleCss.includes('.edit-fps-select'), 'style.css should have .edit-fps-select');
assert(styleCss.includes('.workspace-v3 .edit-fps-control'), 'style.css should have responsive .edit-fps-control');
assert(styleCss.includes('.workspace-v3 .edit-fps-select'), 'style.css should have responsive .edit-fps-select');

// Extract and test export functions and configs from app.js
const appJs = fs.readFileSync('app.js', 'utf8');

// Verify toolbar buttons and select markup
assert(appJs.includes('id="editFpsSelect"'), 'app.js should contain #editFpsSelect');
assert(appJs.includes('data-edit="edl"'), 'app.js should contain data-edit="edl"');
assert(appJs.includes('data-edit="csv"'), 'app.js should contain data-edit="csv"');
assert(appJs.includes('EDL 내보내기'), 'app.js should contain EDL 내보내기 button');
assert(appJs.includes('CSV 내보내기'), 'app.js should contain CSV 내보내기 button');

const createMockElement = (tag = 'div') => {
  const el = {
    tagName: tag.toUpperCase(),
    className: '',
    id: '',
    style: {},
    hidden: false,
    textContent: '',
    value: '',
    innerHTML: '',
    children: [],
    dataset: {},
    firstChild: { textContent: '' },
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() { return false; }
    },
    setAttribute() {},
    getAttribute() { return null; },
    removeAttribute() {},
    append() {},
    prepend() {},
    appendChild() {},
    replaceChildren() {},
    after() {},
    before() {},
    remove() {},
    matches() { return false; },
    insertAdjacentHTML() {},
    closest() { return createMockElement('div'); },
    querySelector() { return createMockElement('div'); },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {},
    focus() {},
    blur() {},
    click() {}
  };
  return el;
};

const dataIndex = JSON.parse(fs.readFileSync('data/index.json', 'utf8'));
const allVideos = dataIndex.chunks.flatMap(c => JSON.parse(fs.readFileSync(c.path, 'utf8')).videos);

// Mock browser environment to test CutRadarEdit
const globalScope = {
  window: {
    addEventListener() {},
    removeEventListener() {},
    SCENE_CATALOGUE: {
      ...dataIndex,
      videos: allVideos
    }
  },
  document: {
    body: createMockElement('body'),
    createElement(tag) { return createMockElement(tag); },
    querySelector(sel) { return createMockElement('div'); },
    querySelectorAll(sel) { return []; },
    getElementById(id) {
      const el = createMockElement('div');
      el.id = id;
      return el;
    },
    addEventListener() {}
  },
  localStorage: {
    store: {},
    getItem(k) { return this.store[k] || null; },
    setItem(k, v) { this.store[k] = String(v); },
    removeItem(k) { delete this.store[k]; }
  },
  MutationObserver: class {
    observe() {}
    disconnect() {}
  },
  URL: {
    createObjectURL() { return 'blob:mock'; },
    revokeObjectURL() {}
  },
  Blob: class {
    constructor(chunks, opts) {
      this.chunks = chunks;
      this.opts = opts;
    }
  },
  Option: class {
    constructor(text, value) {
      this.text = text;
      this.value = value;
    }
  }
};

// Evaluate the edit module logic in a controlled context
const vm = require('vm');
const context = vm.createContext({
  ...globalScope,
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval
});

// Run app.js up to CutRadarEdit
vm.runInContext(appJs, context);
const CutRadarEdit = context.window.CutRadarEdit;
assert(CutRadarEdit, 'window.CutRadarEdit must be exposed');

// Pick 2 real scenes from the dataset for testing
const v1 = allVideos[0];
const s1 = v1.segments[0];
const s2 = v1.segments[1] || v1.segments[0];

const testClips = [
  {
    id: 'c1',
    sceneKey: v1.id + '::' + s1.id,
    videoId: v1.id,
    youtubeId: v1.officialUrl.includes('v=') ? v1.officialUrl.split('v=')[1].slice(0, 11) : 'dQw4w9WgXcQ',
    title: s1.title,
    inMs: 10000,
    outMs: 15000,
    rate: 1.0
  },
  {
    id: 'c2',
    sceneKey: v1.id + '::' + s2.id,
    videoId: v1.id,
    youtubeId: v1.officialUrl.includes('v=') ? v1.officialUrl.split('v=')[1].slice(0, 11) : 'dQw4w9WgXcQ',
    title: s2.title,
    inMs: 30000,
    outMs: 40000,
    rate: 2.0 // 10s source -> 5s playback (Method 2: Record duration adjusted, no M2)
  }
];

// Test 1: Supported FPS configurations
console.log('Test 1: FPS configurations');
const configs = CutRadarEdit.FPS_CONFIGS;
assert(configs['24'], '24 fps config must exist');
assert(configs['23.976'], '23.976 fps config must exist');
assert(configs['29.97-ndf'], '29.97 NDF config must exist');
assert(configs['29.97-df'], '29.97 DF config must exist');
assert(configs['30'], '30 fps config must exist');
assert(configs['60'], '60 fps config must exist');

assert.strictEqual(configs['24'].dropFrame, false);
assert.strictEqual(configs['23.976'].dropFrame, false);
assert.strictEqual(configs['29.97-ndf'].dropFrame, false);
assert.strictEqual(configs['29.97-df'].dropFrame, true);
assert.strictEqual(configs['30'].dropFrame, false);
assert.strictEqual(configs['60'].dropFrame, false);

assert.strictEqual(CutRadarEdit.getFps(), '30', 'Default FPS should be 30');

// Test 2: Timecode formatting
console.log('Test 2: Timecode formatting');
// 30fps
assert.strictEqual(CutRadarEdit.framesToTimecode(0, configs['30']), '00:00:00:00');
assert.strictEqual(CutRadarEdit.framesToTimecode(30, configs['30']), '00:00:01:00');
assert.strictEqual(CutRadarEdit.framesToTimecode(1800, configs['30']), '00:01:00:00');
assert.strictEqual(CutRadarEdit.framesToTimecode(108000, configs['30']), '01:00:00:00');

// 24fps
assert.strictEqual(CutRadarEdit.framesToTimecode(24, configs['24']), '00:00:01:00');
assert.strictEqual(CutRadarEdit.framesToTimecode(1440, configs['24']), '00:01:00:00');

// 60fps
assert.strictEqual(CutRadarEdit.framesToTimecode(60, configs['60']), '00:00:01:00');

// 29.97 DF (SMPTE 12M drop-frame)
assert.strictEqual(CutRadarEdit.framesToTimecode(0, configs['29.97-df']), '00:00:00;00');
assert.strictEqual(CutRadarEdit.framesToTimecode(1799, configs['29.97-df']), '00:00:59;29');
// Frame 1800 must drop 00 and 01 -> 00:01:00;02
assert.strictEqual(CutRadarEdit.framesToTimecode(1800, configs['29.97-df']), '00:01:00;02');
// 10th minute (frame 17982) must NOT drop frame 00 -> 00:10:00;00
assert.strictEqual(CutRadarEdit.framesToTimecode(17982, configs['29.97-df']), '00:10:00;00');

// Test 3: CMX 3600 EDL generation
console.log('Test 3: CMX 3600 EDL generation');
const edl30 = CutRadarEdit.generateEdl(testClips, '30');
console.log('--- Generated EDL (30fps) ---');
console.log(edl30);

assert(edl30.includes('TITLE: CUT_RADAR_EDIT'), 'EDL must have TITLE');
assert(edl30.includes('FCM: NON-DROP FRAME'), '30fps must have FCM: NON-DROP FRAME');
assert(!edl30.includes('M2'), 'Method 2 must NOT have M2 lines');

// Event 001 line check
const edlLines = edl30.split('\r\n');
const ev1 = edlLines.find(l => l.startsWith('001'));
assert(ev1, 'Event 001 must exist');
// 001  AX       V     C        00:00:10:00 00:00:15:00 00:00:00:00 00:00:05:00
assert.strictEqual(ev1, '001  AX       V     C        00:00:10:00 00:00:15:00 00:00:00:00 00:00:05:00');

// Event 002 line check
const ev2 = edlLines.find(l => l.startsWith('002'));
assert(ev2, 'Event 002 must exist');
// Source: 30s to 40s (10s). Record: 5s to 10s (5s duration at 2x rate).
assert.strictEqual(ev2, '002  AX       V     C        00:00:30:00 00:00:40:00 00:00:05:00 00:00:10:00');

// Comments metadata check
assert(edl30.includes(`* FROM CLIP NAME: ${(v1.game ? v1.game + ' · ' : '') + v1.title} - ${s1.title}`));
assert(edl30.includes('* COMMENT:'));
assert(edl30.includes('배속: 1×'));
assert(edl30.includes('배속: 2× (실재생 5.00초)'));

// Test Drop Frame EDL
const edlDf = CutRadarEdit.generateEdl(testClips, '29.97-df');
assert(edlDf.includes('FCM: DROP FRAME'), '29.97-df EDL must have FCM: DROP FRAME');
assert(edlDf.includes(';'), 'Drop Frame timecode must use semicolon');

// Test 4: Extended CSV generation
console.log('Test 4: Extended CSV generation');
const csv30 = CutRadarEdit.generateCsv(testClips, '30');
console.log('--- Generated CSV (30fps) ---');
console.log(csv30);

assert(csv30.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM');
const csvRows = csv30.replace(/^\uFEFF/, '').split('\r\n');
assert.strictEqual(csvRows.length, 3, 'CSV should have 1 header row + 2 data rows');

const expectedHeader = '"Order","Game·Video Title","Scene Title","YouTube URL","YouTube ID","Source In (TC)","Source Out (TC)","Source Duration (sec)","Record In (TC)","Record Out (TC)","Record Duration (sec)","Speed","Tags"';
assert.strictEqual(csvRows[0], expectedHeader, 'CSV Header must match the 13 columns specification');

// Row 1
assert(csvRows[1].includes('"1"'));
assert(csvRows[1].includes(`"${(v1.game ? v1.game + ' · ' : '') + v1.title}"`));
assert(csvRows[1].includes(`"${s1.title}"`));
assert(csvRows[1].includes('"00:00:10:00"'));
assert(csvRows[1].includes('"00:00:15:00"'));
assert(csvRows[1].includes('"5.00"'));
assert(csvRows[1].includes('"00:00:00:00"'));
assert(csvRows[1].includes('"00:00:05:00"'));
assert(csvRows[1].includes('"1×"'));

// Row 2 (2x speed)
assert(csvRows[2].includes('"2"'));
assert(csvRows[2].includes('"00:00:30:00"'));
assert(csvRows[2].includes('"00:00:40:00"'));
assert(csvRows[2].includes('"10.00"')); // Source duration 10s
assert(csvRows[2].includes('"00:00:05:00"')); // Record In 5s
assert(csvRows[2].includes('"00:00:10:00"')); // Record Out 10s
assert(csvRows[2].includes('"5.00"')); // Record duration 5s
assert(csvRows[2].includes('"2×"'));
assert(csvRows[1].includes('"00:00:10:00"'));
assert(csvRows[1].includes('"00:00:15:00"'));
assert(csvRows[1].includes('"5.00"'));
assert(csvRows[1].includes('"00:00:00:00"'));
assert(csvRows[1].includes('"00:00:05:00"'));
assert(csvRows[1].includes('"1×"'));
const s1Tags = Object.values(s1.groups || {}).flat().join(', ');
assert(csvRows[1].includes(`"${s1Tags}"`));

// Row 2 (2x speed)
assert(csvRows[2].includes('"2"'));
assert(csvRows[2].includes('"00:00:30:00"'));
assert(csvRows[2].includes('"00:00:40:00"'));
assert(csvRows[2].includes('"10.00"')); // Source duration 10s
assert(csvRows[2].includes('"00:00:05:00"')); // Record In 5s
assert(csvRows[2].includes('"00:00:10:00"')); // Record Out 10s
assert(csvRows[2].includes('"5.00"')); // Record duration 5s
assert(csvRows[2].includes('"2×"'));

// Test 5: FPS switching & persistence
console.log('Test 5: FPS switching & persistence');
CutRadarEdit.setFps('24');
assert.strictEqual(CutRadarEdit.getFps(), '24');
CutRadarEdit.setFps('29.97-df');
assert.strictEqual(CutRadarEdit.getFps(), '29.97-df');

// Test 6: All FPS options generate valid EDLs
console.log('Test 6: All FPS options generate valid EDLs');
['24', '23.976', '29.97-ndf', '29.97-df', '30', '60'].forEach(fpsKey => {
  const edl = CutRadarEdit.generateEdl(testClips, fpsKey);
  const cfg = CutRadarEdit.FPS_CONFIGS[fpsKey];
  assert(edl.includes(cfg.dropFrame ? 'FCM: DROP FRAME' : 'FCM: NON-DROP FRAME'));
  const csv = CutRadarEdit.generateCsv(testClips, fpsKey);
  assert(csv.startsWith('\uFEFF'));
});

// Test 7: Empty list handling
console.log('Test 7: Empty list handling');
const emptyEdl = CutRadarEdit.generateEdl([], '30');
assert(emptyEdl.includes('TITLE: CUT_RADAR_EDIT'));
const emptyCsv = CutRadarEdit.generateCsv([], '30');
assert.strictEqual(emptyCsv.replace(/^\uFEFF/, '').trim(), expectedHeader);

console.log('All tests passed successfully!');

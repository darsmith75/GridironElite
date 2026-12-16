const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'public', 'player-performance.js'), 'utf8');

function createPerformancePage(responses) {
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) {
      elements.set(id, {
        style: {},
        dataset: {},
        classList: { toggle() {} },
        hidden: true,
        getAttribute(name) { return this[name]; },
        removeAttribute(name) { delete this[name]; },
        load() {},
        pause() { this.paused = true; },
        querySelectorAll() {
          if (this.lastHtml !== this.innerHTML) {
            this.lastHtml = this.innerHTML;
            this.buttons = [...this.innerHTML.matchAll(/data-key="([^"]+)"/g)].map(([, key]) => ({
              dataset: { key },
              addEventListener(event, handler) { this.click = handler; }
            }));
          }
          return this.buttons;
        }
      });
    }
    return elements.get(id);
  }
  const page = { location: { origin: 'http://localhost' } };
  const errors = [];
  vm.runInNewContext(script, {
    window: page,
    document: { getElementById: element },
    fetch: async url => responses[url],
    logPageView() {},
    console: { error: (...args) => errors.push(args) },
    URL
  });
  return { page, element, errors };
}

test('performance loads metrics, proof videos, and training videos', async () => {
  const profile = {
    forty_yard_dash: 4.7,
    metric_videos: JSON.stringify([{ metric_key: 'forty_yard_dash', video_filename: 'proof.mp4', is_verified: true, verified_by: 'Coach' }])
  };
  const { page, element } = createPerformancePage({
    '/api/player/profile': { ok: true, json: async () => profile },
    '/api/player/metric-pro-tips': { ok: true, json: async () => ({ youtube_urls: { forty_yard_dash: 'https://youtu.be/abcdefghijk' } }) }
  });

  await page.performanceMetrics.init();
  assert.equal(element('metricValue').textContent, '4.7s');
  assert.equal(element('metricVideo').src, '/uploads/proof.mp4');
  assert.equal(element('metricVideoNote').textContent, 'Verified by Coach');
  assert.match(element('metricYtFrame').src, /youtube\.com\/embed\/abcdefghijk/);
  assert.equal(element('metricsTabs').querySelectorAll('.metrics-tab').length, 13);

  const videoUrl = element('metricYtFrame').src;
  page.performanceMetrics.setActive(false);
  assert.equal(element('metricVideo').paused, true);
  assert.equal(element('metricYtFrame').src, undefined);
  page.performanceMetrics.setActive(true);
  assert.equal(element('metricYtFrame').src, videoUrl);

  element('metricsTabs').querySelectorAll('.metrics-tab')[1].click();
  assert.equal(element('metricTitle').textContent, 'Vertical Jump');
  assert.equal(element('metricVideoBox').style.display, 'none');
});

test('performance reports failed profile and training video requests', async () => {
  const { page, element, errors } = createPerformancePage({
    '/api/player/profile': { ok: false, status: 503 },
    '/api/player/metric-pro-tips': { ok: false, status: 503 }
  });

  await page.performanceMetrics.init();
  assert.equal(element('performanceLoadStatus').hidden, false);
  assert.match(element('performanceLoadStatus').textContent, /performance values and videos or training videos/);
  assert.equal(element('metricValue').textContent, 'Unavailable');
  assert.equal(errors.length, 2);
});

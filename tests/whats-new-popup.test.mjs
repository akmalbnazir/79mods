import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../assets/whats-new-popup.js', import.meta.url), 'utf8');
const markup = readFileSync(new URL('../sections/whats-new-popup.liquid', import.meta.url), 'utf8');
const end = Date.parse('2026-12-02T00:00:00-05:00');
const hour = 60 * 60 * 1000;

function fixture({ now = end - 24 * hour, dismissed = false, designMode = false } = {}) {
  const listeners = new Map();
  const popupListeners = new Map();
  const intervals = new Map();
  const classes = new Set();
  const storage = new Map();
  const container = { hidden: true };
  const sale = { textContent: '' };
  const label = { textContent: '' };
  const popup = {
    dataset: {},
    open: false,
    showModal() { this.open = true; },
    close() {
      this.open = false;
      popupListeners.get('close')();
    },
    querySelector(selector) {
      return {
        '[data-whats-new-countdowns]': container,
        '[data-whats-new-sale-countdown]': sale,
        '[data-whats-new-sale-label]': label,
      }[selector];
    },
    querySelectorAll: () => [],
    addEventListener: (type, listener) => popupListeners.set(type, listener),
  };
  const document = {
    activeElement: null,
    documentElement: { classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) } },
    querySelectorAll: () => [popup],
    addEventListener: (type, listener) => listeners.set(type, listener),
  };
  let nextInterval = 0;
  runInNewContext(script, {
    document,
    window: { Shopify: { designMode } },
    HTMLElement: class {},
    sessionStorage: {
      getItem: (key) => dismissed ? '1' : storage.get(key),
      setItem: (key, value) => storage.set(key, value),
    },
    Date: { parse: Date.parse, now: () => now },
    setInterval: (callback, delay) => {
      assert.equal(delay, 1000);
      intervals.set(++nextInterval, callback);
      return nextInterval;
    },
    clearInterval: (id) => intervals.delete(id),
    console,
  });
  const tick = (time) => {
    now = time;
    for (const callback of intervals.values()) callback();
  };
  const load = () => listeners.get('shopify:section:load')();
  const unload = () => listeners.get('shopify:section:unload')({
    target: {
      querySelectorAll: () => [popup],
      querySelector: () => popup.open ? popup : null,
    },
  });
  return { popup, container, sale, label, intervals, classes, storage, tick, load, unload };
}

test('popup promotes an extended Cyber Monday sale and has no shipping timer', () => {
  assert.match(markup, /data-whats-new-sale-countdown/);
  assert.match(markup, /EXTENDED CYBER MONDAY SALE \/ TODAY ONLY/);
  assert.match(markup, /Ends at midnight EST, after December 1\./);
  assert.doesNotMatch(markup, /data-whats-new-shipping-countdown|Shipping timer/i);
});

test('sale counts down to the end of December 1 EST', () => {
  const { container, sale, label, tick } = fixture();
  assert.equal(container.hidden, false);
  assert.equal(sale.textContent, '24:00:00');
  assert.equal(label.textContent, 'Extended Cyber Monday ends in');
  tick(end - 24 * hour + 1000);
  assert.equal(sale.textContent, '23:59:59');
});

test('countdown supports more than 24 hours before the deadline', () => {
  const { sale } = fixture({ now: end - 27 * hour });
  assert.equal(sale.textContent, '27:00:00');
});

test('countdown expires at midnight EST and never resets', () => {
  const { sale, label, tick } = fixture();
  tick(end - 1000);
  assert.equal(sale.textContent, '00:00:01');
  tick(end - 1);
  assert.equal(sale.textContent, '00:00:01');
  tick(end);
  assert.equal(sale.textContent, '00:00:00');
  assert.equal(label.textContent, 'Extended Cyber Monday countdown ended');
  tick(end + 9 * hour);
  assert.equal(sale.textContent, '00:00:00');
});

test('countdown resynchronizes after throttling and is consistent across visits', () => {
  const first = fixture();
  const now = end - 7 * hour - 1234;
  first.tick(now);
  const second = fixture({ now });
  assert.equal(first.sale.textContent, '07:00:02');
  assert.equal(first.sale.textContent, second.sale.textContent);
});

test('a visit after the deadline shows an expired countdown', () => {
  const { sale, label } = fixture({ now: end + hour });
  assert.equal(sale.textContent, '00:00:00');
  assert.equal(label.textContent, 'Extended Cyber Monday countdown ended');
});

test('closing the popup stops timers and preserves session dismissal', () => {
  const { popup, intervals, storage, classes } = fixture();
  assert.equal(intervals.size, 1);
  popup.close();
  assert.equal(intervals.size, 0);
  assert.equal(storage.get('79mods-whats-new-extended-cyber-monday-2026-12-01-v1'), '1');
  assert.equal(classes.has('whats-new-open'), false);
});

test('theme-editor loading does not duplicate intervals and unloading cleans them up', () => {
  const { intervals, load, unload, classes } = fixture({ designMode: true });
  load();
  assert.equal(intervals.size, 1);
  unload();
  assert.equal(intervals.size, 0);
  assert.equal(classes.has('whats-new-open'), false);
});

test('a dismissed popup does not start timers outside the theme editor', () => {
  const { popup, intervals, container } = fixture({ dismissed: true });
  assert.equal(popup.open, false);
  assert.equal(container.hidden, true);
  assert.equal(intervals.size, 0);
  assert.equal(fixture({ dismissed: true, designMode: true }).popup.open, true);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../assets/whats-new-popup.js', import.meta.url), 'utf8');
const markup = readFileSync(new URL('../sections/whats-new-popup.liquid', import.meta.url), 'utf8');

function fixture({ dismissed = false, designMode = false } = {}) {
  const listeners = new Map();
  const popupListeners = new Map();
  const classes = new Set();
  const storage = new Map();
  const popup = {
    dataset: {},
    open: false,
    showModal() { this.open = true; },
    close() {
      this.open = false;
      popupListeners.get('close')();
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (type, listener) => popupListeners.set(type, listener),
  };
  const document = {
    activeElement: null,
    documentElement: { classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) } },
    querySelectorAll: () => [popup],
    addEventListener: (type, listener) => listeners.set(type, listener),
  };
  runInNewContext(script, {
    document,
    window: { Shopify: { designMode } },
    HTMLElement: class {},
    sessionStorage: {
      getItem: (key) => dismissed ? '1' : storage.get(key),
      setItem: (key, value) => storage.set(key, value),
    },
    console,
  });
  const load = () => listeners.get('shopify:section:load')();
  const unload = () => listeners.get('shopify:section:unload')({
    target: {
      querySelectorAll: () => [popup],
      querySelector: () => popup.open ? popup : null,
    },
  });
  return { popup, classes, storage, load, unload };
}

test('popup promotes the Christmas Sale with no countdown or shipping timer', () => {
  assert.match(markup, /CHRISTMAS SALE/);
  assert.doesNotMatch(markup, /Winter Sale/i);
  assert.doesNotMatch(markup, /Cyber Monday/i);
  assert.doesNotMatch(markup, /today only/i);
  assert.doesNotMatch(markup, /data-whats-new-countdowns|data-whats-new-sale-countdown/);
  assert.doesNotMatch(markup, /data-whats-new-shipping-countdown|Shipping timer/i);
});

test('popup script has no countdown deadline', () => {
  assert.doesNotMatch(script, /Cyber Monday/i);
  assert.doesNotMatch(script, /setInterval|Date\.parse/);
});

test('opening the popup locks the storefront behind it', () => {
  const { popup, classes } = fixture();
  assert.equal(popup.open, true);
  assert.equal(classes.has('whats-new-open'), true);
});

test('closing the popup preserves session dismissal', () => {
  const { popup, storage, classes } = fixture();
  popup.close();
  assert.equal(storage.get('79mods-whats-new-christmas-sale-v1'), '1');
  assert.equal(classes.has('whats-new-open'), false);
});

test('theme-editor loading and unloading keeps the storefront unlocked afterwards', () => {
  const { popup, load, unload, classes } = fixture({ designMode: true });
  load();
  assert.equal(popup.open, true);
  unload();
  assert.equal(classes.has('whats-new-open'), false);
});

test('a dismissed popup stays closed outside the theme editor', () => {
  const { popup } = fixture({ dismissed: true });
  assert.equal(popup.open, false);
  assert.equal(fixture({ dismissed: true, designMode: true }).popup.open, true);
});

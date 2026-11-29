import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../assets/campaign-price-help.js', import.meta.url), 'utf8');

class TestNode {
  constructor(parent = null) {
    this.parent = parent;
  }

  contains(target) {
    for (let node = target; node; node = node.parent) {
      if (node === this) return true;
    }
    return false;
  }
}

class TestElement extends TestNode {
  closest() {
    for (let node = this; node; node = node.parent) {
      if (node.isHelp) return node;
    }
    return null;
  }

  matches(selector) {
    if (selector === ':focus-visible') return Boolean(this.focusVisible);
    if (selector === ':hover') return Boolean(this.hovered);
    return false;
  }
}

function fixture() {
  const help = new TestElement();
  help.isHelp = true;
  help.open = false;
  const trigger = new TestElement(help);
  const tooltip = new TestElement(help);
  const outside = new TestElement();
  const listeners = new Map();
  const document = {
    activeElement: outside,
    addEventListener: (type, listener) => listeners.set(type, listener),
    querySelectorAll: () => help.open ? [help] : [],
  };
  runInNewContext(script, { document, Element: TestElement, Node: TestNode });
  const dispatch = (type, properties) => listeners.get(type)(properties);
  return { help, trigger, tooltip, outside, document, dispatch };
}

test('mouse hover opens the help and allows moving into its tooltip', () => {
  const { help, trigger, tooltip, outside, dispatch } = fixture();
  dispatch('pointerover', { target: trigger, relatedTarget: outside, pointerType: 'mouse' });
  assert.equal(help.open, true);
  dispatch('pointerout', { target: trigger, relatedTarget: tooltip, pointerType: 'mouse' });
  assert.equal(help.open, true);
  dispatch('pointerout', { target: tooltip, relatedTarget: outside, pointerType: 'mouse' });
  assert.equal(help.open, false);
});

test('touch does not trigger hover and an outside tap closes help', () => {
  const { help, trigger, outside, dispatch } = fixture();
  dispatch('pointerover', { target: trigger, relatedTarget: outside, pointerType: 'touch' });
  assert.equal(help.open, false);
  help.open = true;
  dispatch('pointerdown', { target: trigger });
  assert.equal(help.open, true);
  dispatch('pointerdown', { target: outside });
  assert.equal(help.open, false);
});

test('keyboard focus opens help and Escape closes it', () => {
  const { help, trigger, outside, document, dispatch } = fixture();
  trigger.focusVisible = true;
  document.activeElement = trigger;
  dispatch('pointerdown', { target: trigger });
  dispatch('focusin', { target: trigger });
  assert.equal(help.open, false);
  dispatch('keydown', { key: 'Tab' });
  dispatch('focusin', { target: trigger });
  assert.equal(help.open, true);
  dispatch('keydown', { key: 'Escape' });
  assert.equal(help.open, false);
  help.open = true;
  dispatch('focusout', { target: trigger, relatedTarget: outside });
  assert.equal(help.open, false);
});

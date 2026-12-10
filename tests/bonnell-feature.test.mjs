import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const homepage = JSON.parse(read('../templates/index.json').replace(/^\/\*[\s\S]*?\*\//, ''));
const feature = read('../sections/bonnell-feature.liquid');

test('homepage introduces Bonnell directly after the hero without removing the sale', () => {
  const hero = homepage.order.indexOf('hero');
  assert.equal(homepage.order[hero + 1], 'bonnell_feature');
  assert.equal(homepage.sections.bonnell_feature.type, 'bonnell-feature');
  assert.ok(homepage.order.includes('black_friday_deals'));
});

test('Bonnell feature uses a product image from the collection and links to it', () => {
  assert.match(feature, /collections\['bonnell-parts'\]/);
  assert.match(feature, /for product in bonnell\.products[\s\S]*if product\.featured_image[\s\S]*assign bonnell_product_image = product\.featured_image/);
  assert.match(feature, /if bonnell_product_image[\s\S]*bonnell_product_image \| image_url/);
  assert.match(feature, /href="{{ routes\.collections_url }}\/bonnell-parts"/);
  assert.doesNotMatch(feature, /bonnell-feature-mark/);
});

test('Bonnell collection appears between wheels and lights with a new badge', () => {
  for (const path of ['../layout/theme.liquid', '../sections/main-collection.liquid']) {
    const markup = read(path);
    assert.match(markup, /href="{{ routes\.collections_url }}\/bonnell-parts"{% if collection\.handle == 'bonnell-parts' %} aria-current="page"{% endif %}/);
    assert.match(markup, /\/emoto-wheels"[\s\S]*?\/bonnell-parts"[^<]*[\s\S]*?class="new-badge">NEW<\/span>[\s\S]*?\/plug-and-play-emoto-lights"/);
  }
});

test('homepage replaces bundle and category sections while preserving the sale', () => {
  assert.ok(!homepage.order.includes('black_friday_bundles'));
  assert.ok(!homepage.order.includes('category_grid'));
  assert.ok(homepage.order.includes('black_friday_deals'));
  const header = read('../sections/header.liquid');
  assert.match(header, /\/bonnell-parts"[\s\S]*?Bonnell Parts <span class="new-badge">NEW<\/span>/);
  assert.doesNotMatch(header, /black-friday-bundle-link/);
  assert.doesNotMatch(read('../sections/hero.liquid'), /href="#shop"/);
});

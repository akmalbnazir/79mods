import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const snippet = readFileSync(new URL('../snippets/campaign-compare-price-js.liquid', import.meta.url), 'utf8');
const pricingScript = readFileSync(new URL('../assets/campaign-pricing.js', import.meta.url), 'utf8');
const productPriceSnippet = readFileSync(new URL('../snippets/campaign-product-price.liquid', import.meta.url), 'utf8');
const productTemplate = readFileSync(new URL('../sections/main-product.liquid', import.meta.url), 'utf8');

function priceHelper(includeCosts) {
  const setting = '{{ settings.campaign_reference_totals | json }}';
  assert.ok(snippet.includes(setting), 'Campaign setting must be rendered into the price helper');
  const rendered = snippet.replace(setting, JSON.stringify(includeCosts));
  return runInNewContext(`${pricingScript}\n${rendered}\n({ referencePrice, discountedReferencePrice, referencePriceLabel })`);
}

test('campaign reference prices add 23.75% and round to minor units', () => {
  const { referencePrice, referencePriceLabel } = priceHelper(true);
  for (const [price, expected] of [[0, 0], [1, 1], [12000, 14850], [18595, 23011], [22390, 27708]]) {
    assert.equal(referencePrice(price), expected);
  }
  assert.match(referencePriceLabel, /base tax, fees and shipping/);
});

test('turning off campaign reference pricing restores the original amount', () => {
  const { referencePrice, referencePriceLabel } = priceHelper(false);
  for (const price of [0, 1, 12000, 18595, 22390]) {
    assert.equal(referencePrice(price), price);
  }
  assert.equal(referencePriceLabel, 'Regular price: ');
});

test('20% sitewide comparisons use the rounded reference amount', () => {
  const { discountedReferencePrice } = priceHelper(true);
  for (const [price, expected] of [[0, 0], [1, 1], [7, 7], [10000, 9900], [12000, 11880], [18595, 18409]]) {
    assert.equal(discountedReferencePrice(price, 20), expected);
  }
});

test('reference discounts use the original price when the campaign setting is off', () => {
  const { discountedReferencePrice } = priceHelper(false);
  assert.equal(discountedReferencePrice(10000, 20), 8000);
  assert.equal(discountedReferencePrice(7, 20), 6);
});

test('all storefront product surfaces use the shared 20% reference-price snippet', () => {
  for (const path of [
    '../sections/main-collection.liquid',
    '../sections/main-search.liquid',
    '../sections/black-friday-deals.liquid',
    '../sections/whats-new-popup.liquid',
    '../sections/main-product.liquid',
  ]) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(source, /render 'campaign-product-price'/, `${path} must use shared campaign pricing`);
  }
  assert.match(productPriceSnippet, /discount: 20/, 'Product prices must take 20% off the reference');
  assert.match(productPriceSnippet, /render 'campaign-compare-price', price: price/, 'The reference must be 1.2375x the product price');
  assert.match(productPriceSnippet, /render 'campaign-sitewide-percent' %\}% off reference total/);
  assert.match(productTemplate, /CampaignPricing\.productPriceMarkup\(variant\.price/, 'Variant changes must use the shared price calculation');
});

function productPricingFixture(includeCosts) {
  const script = productTemplate.match(/<script>\s*([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'Product variant script must exist');
  const setting = '{{ settings.campaign_reference_totals | json }}';
  const helper = snippet.replace(setting, JSON.stringify(includeCosts));
  const rendered = script
    .replace('{{ cart.currency.iso_code | json }}', JSON.stringify('USD'))
    .replace("{% render 'campaign-compare-price-js' %}", helper);
  const variants = [
    { id: 1, options: ['Sale'], price: 10000, compare_at_price: 12000, available: true },
    { id: 2, options: ['Regular'], price: 10000, compare_at_price: null, available: true },
  ];
  let selected = 'Sale';
  let update;
  const selectedLabel = {};
  const fieldset = {
    querySelector: (selector) => selector === 'input:checked' ? { value: selected } : selectedLabel,
  };
  const options = {
    querySelectorAll: () => [fieldset],
    addEventListener: (type, listener) => {
      assert.equal(type, 'change');
      update = listener;
    },
  };
  const id = {};
  const button = {};
  const price = {};
  const help = { open: true };
  const referenceNote = { hidden: true, querySelector: () => help };
  const basePrice = {};
  const comparisonNote = { hidden: true, querySelector: () => basePrice };
  const elements = {
    '[data-product-options]': options,
    '[data-product-variants]': { textContent: JSON.stringify(variants) },
    '[data-variant-id]': id,
    '[data-add-to-cart]': button,
    '[data-product-price]': price,
    '[data-reference-price-note]': includeCosts ? referenceNote : null,
    '[data-comparison-price-note]': includeCosts ? comparisonNote : null,
    '.product-main-image': null,
  };
  const document = { currentScript: { previousElementSibling: { querySelector: (selector) => elements[selector] } } };
  const window = { location: { href: 'https://example.test/products/part' }, history: { replaceState() {} } };
  runInNewContext(`${pricingScript}\n${rendered}`, { document, window, URL });
  assert.ok(update, 'Variant change handler must be registered');
  return {
    select(value) {
      selected = value;
      update();
    },
    id,
    price,
    referenceNote,
    comparisonNote,
    basePrice,
    help,
  };
}

test('every product variant shows 20% off its 1.2375x reference amount', () => {
  const fixture = productPricingFixture(true);
  const money = (cents) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(cents / 100);
  fixture.select('Sale');
  assert.equal(fixture.id.value, 1);
  assert.equal(fixture.price.innerHTML, `<span class="campaign-product-prices" data-campaign-product-price data-base-price="10000"><strong>${money(9900)}</strong><s><span class="visually-hidden">Regular total including base tax, fees and shipping: </span>${money(12375)}</s><span class="campaign-discount-label">20% off reference total</span></span>`);
  assert.equal(fixture.basePrice.textContent, money(10000));
  assert.equal(fixture.referenceNote.hidden, false);
  assert.equal(fixture.comparisonNote.hidden, false);

  fixture.select('Regular');
  assert.equal(fixture.id.value, 2);
  assert.equal(fixture.price.innerHTML, `<span class="campaign-product-prices" data-campaign-product-price data-base-price="10000"><strong>${money(9900)}</strong><s><span class="visually-hidden">Regular total including base tax, fees and shipping: </span>${money(12375)}</s><span class="campaign-discount-label">20% off reference total</span></span>`);
  assert.equal(fixture.referenceNote.hidden, false);
  assert.equal(fixture.comparisonNote.hidden, false);
  assert.equal(fixture.help.open, true);
});

test('product variants retain Shopify prices when the campaign setting is off', () => {
  const fixture = productPricingFixture(false);
  const money = (cents) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(cents / 100);
  fixture.select('Sale');
  assert.equal(fixture.price.innerHTML, `<span class="campaign-product-prices" data-campaign-product-price data-base-price="10000"><strong>${money(10000)}</strong><s><span class="visually-hidden">Regular price: </span>${money(12000)}</s></span>`);
});

function* descendants(node) {
  yield node;
  for (const child of node.childNodes ?? []) yield* descendants(child);
}

function attribute(node, name) {
  return node.attrs?.find((item) => item.name === name)?.value;
}

function hasClass(node, name) {
  return attribute(node, 'class')?.split(/\s+/).includes(name) ?? false;
}

function findClass(node, name) {
  return [...descendants(node)].find((child) => hasClass(child, name));
}

function textContent(node) {
  if (node.nodeName === '#text') return node.value;
  if (hasClass(node, 'visually-hidden')) return '';
  return (node.childNodes ?? []).map(textContent).join('');
}

function displayedMinorUnits(node) {
  const text = textContent(node).trim();
  assert.match(text, /[.,]\d{2}\D*$/, `Preview test needs a two-decimal currency: ${text}`);
  return Number(text.replace(/[^\d]/g, ''));
}

async function fetchPreview(url) {
  const origin = new URL(url).origin;
  const cookies = new Map();
  let current = new URL(url);
  for (let redirects = 0; redirects <= 5; redirects += 1) {
    const cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    const response = await fetch(current, { redirect: 'manual', headers: cookie ? { cookie } : {} });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get('location');
    assert.ok(location, 'Preview redirect must have a location');
    const next = new URL(location, current);
    assert.equal(next.origin, origin, 'Preview redirect must stay on the same origin');
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(';', 1)[0];
      const separator = pair.indexOf('=');
      assert.ok(separator > 0, 'Preview cookie must have a name');
      cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
    current = next;
  }
  throw new Error('Too many preview redirects');
}

for (const [name, url, includeCosts, variable] of [
  ['enabled', process.env.CAMPAIGN_PREVIEW_URL, true, 'CAMPAIGN_PREVIEW_URL'],
  ['disabled', process.env.CAMPAIGN_PREVIEW_OFF_URL, false, 'CAMPAIGN_PREVIEW_OFF_URL'],
]) {
  test(`Shopify preview renders deal comparisons with campaign setting ${name}`, { skip: url ? false : `Set ${variable} to run` }, async () => {
    const { parse } = await import('parse5');
    const response = await fetchPreview(url);
    assert.equal(response.status, 200);
    const document = parse(await response.text());
    const cards = [...descendants(document)].filter((node) => hasClass(node, 'bf-deal-card'));
    const available = cards.filter((card) => findClass(card, 'bf-deal-price-values'));
    assert.ok(available.length > 0, 'Preview must contain at least one available deal');

    for (const card of available) {
      const base = Number(attribute(card, 'data-base-price'));
      const reference = includeCosts ? Math.round(base * 1.2375) : base;
      const comparison = Math.round(reference * 0.8);
      const values = findClass(card, 'bf-deal-price-values');
      const sale = [...descendants(values)].find((node) => node.tagName === 'strong');
      const crossedOut = [...descendants(values)].find((node) => node.tagName === 's');
      const label = findClass(values, 'campaign-discount-label') ?? findClass(card, 'bf-deal-price-label');
      const link = findClass(card, 'bf-deal-card-link');
      assert.equal(displayedMinorUnits(sale), comparison);
      assert.equal(displayedMinorUnits(crossedOut), reference);
      assert.equal(Number(attribute(card, 'data-checkout-price')), Math.round(base * 0.8));
      assert.equal(Boolean(findClass(card, 'campaign-price-help')), includeCosts);
      assert.equal(textContent(label).replace(/\s+/g, ' ').trim(), includeCosts ? '20% off reference total' : 'With 20% off at checkout');
      assert.equal(attribute(link, 'aria-describedby'), attribute(values, 'id'));
    }

    const note = findClass(document, 'bf-deals-note');
    assert.match(textContent(note), includeCosts ? /20% off the crossed-out reference total/i : /advertised checkout prices/i);

    if (includeCosts) {
      const collectionUrl = new URL(url);
      collectionUrl.pathname = '/collections/all';
      const collectionResponse = await fetchPreview(collectionUrl);
      assert.equal(collectionResponse.status, 200);
      const collectionDocument = parse(await collectionResponse.text());
      const productCards = [...descendants(collectionDocument)].filter((node) => hasClass(node, 'collection-product'));
      assert.ok(productCards.length > 0, 'All-products collection preview must contain product cards');
      for (const card of productCards) {
        const values = findClass(card, 'campaign-product-prices');
        assert.ok(values, 'Every collection product must show campaign pricing');
        const base = Number(attribute(values, 'data-base-price'));
        const reference = Math.round(base * 1.2375);
        assert.equal(displayedMinorUnits([...descendants(values)].find((node) => node.tagName === 'strong')), Math.round(reference * 0.8));
        assert.equal(displayedMinorUnits([...descendants(values)].find((node) => node.tagName === 's')), reference);
        assert.equal(textContent(findClass(values, 'campaign-discount-label')).replace(/\s+/g, ' ').trim(), '20% off reference total');
      }

      const productUrl = new URL(url);
      productUrl.pathname = '/products/rear-ultra-bee-brakes';
      const productResponse = await fetchPreview(productUrl);
      assert.equal(productResponse.status, 200);
      const productDocument = parse(await productResponse.text());
      const productPrices = [...descendants(productDocument)].filter((node) => hasClass(node, 'campaign-product-prices'));
      assert.equal(productPrices.length, 1, 'Product detail page must show campaign pricing');
      const price = productPrices[0];
      const base = Number(attribute(price, 'data-base-price'));
      const reference = Math.round(base * 1.2375);
      assert.equal(displayedMinorUnits([...descendants(price)].find((node) => node.tagName === 'strong')), Math.round(reference * 0.8));
      assert.equal(displayedMinorUnits([...descendants(price)].find((node) => node.tagName === 's')), reference);
      assert.equal(textContent(findClass(price, 'campaign-discount-label')).replace(/\s+/g, ' ').trim(), '20% off reference total');
    }
  });
}

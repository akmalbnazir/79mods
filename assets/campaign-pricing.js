(() => {
  const referencePrice = (price, includeCosts) => includeCosts ? Math.round(price * 1.5) : price;
  const discountedReferencePrice = (price, discount, includeCosts) => Math.round(referencePrice(price, includeCosts) * (100 - discount) / 100);
  const referencePriceLabel = (includeCosts) => includeCosts ? 'Regular total including base tax, fees and shipping: ' : 'Regular price: ';
  const productPriceMarkup = (price, { enabled, money, compareAt = 0, from = false }) => {
    const displayed = enabled ? discountedReferencePrice(price, 60, true) : price;
    const reference = enabled ? price : compareAt;
    const crossedOut = enabled || compareAt > price
      ? `<s><span class="visually-hidden">${referencePriceLabel(enabled)}</span>${money(referencePrice(reference, enabled))}</s>`
      : '';
    return `<span class="campaign-product-prices" data-campaign-product-price data-base-price="${price}"><strong>${from ? 'From ' : ''}${money(displayed)}</strong>${crossedOut}${enabled ? '<span class="campaign-discount-label">60% off reference total</span>' : ''}</span>`;
  };
  globalThis.CampaignPricing = { referencePrice, discountedReferencePrice, referencePriceLabel, productPriceMarkup };
})();

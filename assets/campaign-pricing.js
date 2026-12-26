(() => {
  const sitewideDiscountPercent = 25;
  const referencePrice = (price, includeCosts) => includeCosts ? Math.round(price * 1.2375) : price;
  const discountedReferencePrice = (price, discount, includeCosts) => Math.round(referencePrice(price, includeCosts) * (100 - discount) / 100);
  const referencePriceLabel = (includeCosts) => includeCosts ? 'Regular total including base tax, fees and shipping: ' : 'Regular price: ';
  const productPriceMarkup = (price, { enabled, money, from = false, discount = sitewideDiscountPercent }) => {
    const displayed = discountedReferencePrice(price, discount, enabled);
    const crossedOut = `<s><span class="visually-hidden">${referencePriceLabel(enabled)}</span>${money(referencePrice(price, enabled))}</s>`;
    return `<span class="campaign-product-prices" data-campaign-product-price data-base-price="${price}"><strong>${from ? 'From ' : ''}${money(displayed)}</strong>${crossedOut}<span class="campaign-discount-label">${discount}% off${enabled ? ' reference total' : ' at checkout'}</span></span>`;
  };
  globalThis.CampaignPricing = { referencePrice, discountedReferencePrice, referencePriceLabel, productPriceMarkup };
})();

(() => {
  const selector = '[data-campaign-price-help]';
  const helpFor = (target) => target instanceof Element ? target.closest(selector) : null;
  const contains = (help, target) => target instanceof Node && help.contains(target);
  let pointerInteraction = false;

  document.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    const help = helpFor(event.target);
    if (help && !contains(help, event.relatedTarget)) help.open = true;
  });

  document.addEventListener('pointerout', (event) => {
    if (event.pointerType !== 'mouse') return;
    const help = helpFor(event.target);
    if (help && !contains(help, event.relatedTarget) && !help.contains(document.activeElement)) help.open = false;
  });

  document.addEventListener('pointerdown', (event) => {
    pointerInteraction = true;
    document.querySelectorAll(`${selector}[open]`).forEach((help) => {
      if (!contains(help, event.target)) help.open = false;
    });
  });

  document.addEventListener('focusin', (event) => {
    const help = helpFor(event.target);
    if (help && !pointerInteraction && event.target.matches(':focus-visible')) help.open = true;
  });

  document.addEventListener('focusout', (event) => {
    const help = helpFor(event.target);
    if (help && !contains(help, event.relatedTarget) && !help.matches(':hover')) help.open = false;
  });

  document.addEventListener('keydown', (event) => {
    pointerInteraction = false;
    if (event.key === 'Escape') {
      document.querySelectorAll(`${selector}[open]`).forEach((help) => { help.open = false; });
    }
  });
})();

(() => {
  const key = '79mods-whats-new-extended-cyber-monday-2026-12-01-v1';
  const saleEnds = Date.parse('2026-12-02T00:00:00-05:00');
  const countdownIntervals = new WeakMap();
  const stopCountdowns = (popup) => {
    const interval = countdownIntervals.get(popup);
    if (interval !== undefined) {
      clearInterval(interval);
      countdownIntervals.delete(popup);
    }
  };
  const startCountdowns = (popup) => {
    const container = popup.querySelector('[data-whats-new-countdowns]');
    if (!container) return;
    const countdown = popup.querySelector('[data-whats-new-sale-countdown]');
    const label = popup.querySelector('[data-whats-new-sale-label]');
    if (!countdown || !label) return;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((saleEnds - Date.now()) / 1000));
      const hours = Math.floor(remaining / 3600);
      const minutes = Math.floor(remaining % 3600 / 60);
      const seconds = remaining % 60;
      countdown.textContent = [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
      label.textContent = remaining > 0 ? 'Extended Cyber Monday ends in' : 'Extended Cyber Monday countdown ended';
    };
    update();
    container.hidden = false;
    countdownIntervals.set(popup, setInterval(update, 1000));
  };
  const remember = () => {
    try {
      sessionStorage.setItem(key, '1');
    } catch (error) {
      console.warn('Could not save the What\'s New popup preference.', error);
    }
  };
  const initialize = () => {
    document.querySelectorAll('[data-whats-new]').forEach((popup) => {
      if (popup.dataset.initialized || typeof popup.showModal !== 'function') return;
      popup.dataset.initialized = 'true';
      if (!window.Shopify?.designMode) {
        try {
          if (sessionStorage.getItem(key)) return;
        } catch (error) {
          console.warn('Could not read the What\'s New popup preference.', error);
        }
      }
      const previousFocus = document.activeElement;
      popup.querySelectorAll('[data-whats-new-close]').forEach((button) => {
        button.addEventListener('click', () => popup.close());
      });
      popup.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          popup.close();
        }
      });
      popup.querySelectorAll('a').forEach((link) => link.addEventListener('click', remember));
      popup.addEventListener('close', () => {
        stopCountdowns(popup);
        remember();
        document.documentElement.classList.remove('whats-new-open');
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
      });
      popup.showModal();
      startCountdowns(popup);
      document.documentElement.classList.add('whats-new-open');
    });
  };
  initialize();
  document.addEventListener('shopify:section:load', initialize);
  document.addEventListener('shopify:section:unload', (event) => {
    event.target.querySelectorAll('[data-whats-new]').forEach(stopCountdowns);
    if (event.target.querySelector('[data-whats-new][open]')) {
      document.documentElement.classList.remove('whats-new-open');
    }
  });
})();

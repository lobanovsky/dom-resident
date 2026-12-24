// Нужны две непрерывные секунды видимости хотя бы половины карточки.
export function trackBoardViews(host, signal, send) {
  const recorded = new Set();
  const timers = new Map();
  let observer;

  async function record(id) {
    if (signal.aborted || recorded.has(id)) return;
    recorded.add(id);
    try {
      await send(id);
    } catch {
      // Ошибка статистики не мешает чтению. При следующем показе попробуем снова.
      recorded.delete(id);
    }
  }

  function stop() {
    observer?.disconnect();
    observer = null;
    timers.forEach(timer => clearTimeout(timer));
    timers.clear();
  }

  function refresh() {
    stop();
    if (signal.aborted || document.hidden || !host.isConnected || !globalThis.IntersectionObserver) return;
    const cards = host.querySelectorAll('[data-view-id]');
    if (!cards.length) return;
    observer = new IntersectionObserver((entries, current) => {
      if (current !== observer || document.hidden) return;
      for (const { target, intersectionRatio } of entries) {
        clearTimeout(timers.get(target));
        timers.delete(target);
        if (intersectionRatio < 0.5) continue;
        timers.set(target, setTimeout(() => {
          timers.delete(target);
          if (target.isConnected && !document.hidden) record(Number(target.dataset.viewId));
        }, 2000));
      }
    }, { threshold: 0.5 });
    for (const card of cards) {
      if (!recorded.has(Number(card.dataset.viewId))) observer.observe(card);
    }
  }

  document.addEventListener('visibilitychange', refresh, { signal });
  signal.addEventListener('abort', stop, { once: true });
  return { refresh, record };
}

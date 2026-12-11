export function createWorker(
  store,
  { clock = Date.now, interval = 1000, onError = console.error } = {},
) {
  let lastSuccess = null,
    failed = false,
    stopped = false;
  function tick() {
    if (stopped) return;
    try {
      store.tick();
      lastSuccess = clock();
      failed = false;
    } catch (error) {
      failed = true;
      onError("Check-in worker failed:", error.message);
    }
  }
  tick();
  const timer = setInterval(tick, interval);
  return {
    tick,
    healthy: () =>
      !stopped &&
      !failed &&
      lastSuccess !== null &&
      clock() - lastSuccess < 5000,
    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}

// Keep writes ordered even when the previous response is slow or fails.
export function serialWriter(write) {
  let tail = Promise.resolve();
  return (value) => {
    const next = tail.catch(() => {}).then(() => write(value));
    tail = next;
    return next;
  };
}

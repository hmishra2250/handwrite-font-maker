import { useSyncExternalStore } from "react";

/** A value outside React that components can follow. It outlives page changes inside the site. */
export function shared<T>(value: T) {
  const listeners = new Set<() => void>(), first = value;
  return {
    get: () => value,
    set(next: T) {
      if (next === value) return;
      value = next;
      listeners.forEach((l) => l());
    },
    /** Waits until the value is as asked for. */
    until: (fits: (v: T) => boolean) => new Promise<void>((done) => {
      const look = () => void (fits(value) && (listeners.delete(look), done()));
      listeners.add(look);
      look();
    }),
    /** The value in a component. On the server and in the first render it is the starting value. */
    use: () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => value, () => first),
  };
}

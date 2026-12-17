import { useCallback, useEffect, useRef, useState } from "react";

export function useStableCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
) {
  const ref = useRef(callback);

  useEffect(() => {
    ref.current = callback;
  }, [callback]);

  return useCallback((...args: Args) => ref.current(...args), []);
}

export function useValueRef<T>(value: T) {
  const ref = useRef(value);

  useEffect(() => {
    ref.current = value;
  }, [value]);

  return ref;
}

export function useDebouncedCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
  delay: number,
) {
  const timer = useRef<number | null>(null);
  const stable = useStableCallback(callback);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  return useCallback(
    (...args: Args) => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        timer.current = null;
        stable(...args);
      }, delay);
    },
    [delay, stable],
  );
}

export function useInterval(callback: () => void, delay: number | null) {
  const stable = useStableCallback(callback);
  useEffect(() => {
    if (delay === null) return;
    const id = window.setInterval(() => stable(), delay);
    return () => window.clearInterval(id);
  }, [delay, stable]);
}

export function useKeyDown(
  combo: { key: string; meta?: boolean; shift?: boolean },
  handler: (event: KeyboardEvent) => void,
) {
  const stable = useStableCallback(handler);
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const metaMatches = combo.meta ? event.metaKey || event.ctrlKey : !(event.metaKey || event.ctrlKey);
      if (!metaMatches) return;
      if (event.key.toLowerCase() !== combo.key.toLowerCase()) return;
      event.preventDefault();
      stable(event);
      setPressed(true);
    }
    function onKeyUp() {
      setPressed(false);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [combo.key, combo.meta, stable]);

  return pressed;
}

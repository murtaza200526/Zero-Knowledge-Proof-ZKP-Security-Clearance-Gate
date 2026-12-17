import { useCallback, useEffect, useRef, useState } from 'react';

/** Runs an async loader and tracks loading / error / data. `deps` re-run it. */
export function useAsync(loader, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ status: enabled ? 'loading' : 'idle', data: null, error: null });
  const seq = useRef(0);
  const run = useCallback(async () => {
    if (!enabled) return;
    const id = ++seq.current;
    setState((s) => ({ ...s, status: s.data ? 'refreshing' : 'loading', error: null }));
    try {
      const data = await loader();
      if (id === seq.current) setState({ status: 'ready', data, error: null });
    } catch (error) {
      if (id === seq.current) setState((s) => ({ ...s, status: 'error', error }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
  useEffect(() => {
    run();
  }, [run]);
  // When a loader becomes enabled, report "loading" on that first render rather
  // than "idle", so callers never see a non-loading state without data.
  const status = enabled && state.status === 'idle' ? 'loading' : state.status;
  return { ...state, status, reload: run };
}

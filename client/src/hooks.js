import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

// Loads `path` whenever it changes. Pass null to skip loading.
// `data` is null until the response for the current path arrives, so a new path shows the loading state.
// `reload()` refetches and resolves once the new data is in place.
export function useApi(path) {
  const [result, setResult] = useState({});

  const reload = useCallback(
    () =>
      api(path).then(
        (data) => setResult({ path, data }),
        (err) => setResult({ path, error: err.message })
      ),
    [path]
  );

  useEffect(() => {
    if (path) reload();
  }, [path, reload]);

  // Ignore a response that belongs to an earlier path
  const current = result.path === path ? result : {};
  return { data: current.data ?? null, error: current.error ?? '', reload };
}

// Error/notice banners plus a wrapper that runs an async action and reloads the page data.
// The action resolves to the notice to show (or nothing); a thrown error becomes the error banner.
// `key` marks what is busy (e.g. a row id) so only that control is disabled.
export function useFeedback() {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(null);

  async function run(action, { key = true, reload } = {}) {
    setError('');
    setNotice('');
    setBusy(key);
    try {
      const message = await action();
      if (message) setNotice(message);
      await reload?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  return { error, notice, busy, setError, setNotice, run };
}

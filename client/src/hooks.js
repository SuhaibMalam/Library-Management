import { useState } from 'react';

// Error/notice banners plus a wrapper that runs an async action, reports the outcome and reloads the page data.
// `key` marks what is busy (e.g. a row id) so only that control is disabled.
export function useFeedback() {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(null);

  async function run(action, say, { key = true, reload } = {}) {
    setError('');
    setNotice('');
    setBusy(key);
    try {
      const result = await action();
      if (say) setNotice(say(result));
      await reload?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  return { error, notice, busy, setError, setNotice, run };
}

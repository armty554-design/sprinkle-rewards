import { useEffect, useState } from 'react';
import { describeServerError } from '../../utils/server';

/** Loads one list when a section opens. `run` sends a change whose answer carries the updated list. */
export function useServerList(send, listAction, field) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const run = async (action, payload) => {
    setIsBusy(true);
    setError('');
    const result = await send(action, payload);
    setIsBusy(false);
    if (result.ok) setItems(result[field]);
    else setError(describeServerError(result.error));
    return result;
  };
  const reload = () => run(listAction);

  useEffect(() => {
    reload();
    // Only when the section opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { items, error, isBusy, run, reload };
}

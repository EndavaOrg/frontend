import { useEffect, useState } from 'react';
import axios from 'axios';
import { buildSearchQuery } from '../utils/searchQuery';

export type ListingType = 'cars' | 'motorcycles' | 'trucks';

/** Sporočilo, ko backend ne odgovori ali vrne napako (prej je uporabnik videl samo prazne sezname). */
export const SERVER_ERROR_MESSAGE =
  'Strežnik trenutno ni dosegljiv ali je prišlo do napake. Poskusite znova pozneje.';

/**
 * Število zadetkov za gumb »N rezultatov«.
 * Kliče /api/{type}/count, ki vrne samo število (prej se je za štetje prenesel celoten seznam oglasov, ~2,8 MB).
 * Zastareli odgovori se prekličejo, zato hitro menjavanje filtrov ne pokaže napačnega števila.
 */
export function useResultCount(type: ListingType, form: Record<string, unknown>) {
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const query = buildSearchQuery(form);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    axios
      .get(`${import.meta.env.VITE_BACKEND_API_URL}/api/${type}/count?${query}`, { signal: controller.signal })
      .then((res) => {
        const n = res.data?.count;
        const valid = typeof n === 'number';
        setCount(valid ? n : null);
        setError(!valid);
      })
      .catch((err) => {
        if (axios.isCancel(err)) return;
        console.error(`Failed to fetch ${type} count:`, err);
        setCount(null);
        setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [type, query]);

  return { count, loading, error };
}

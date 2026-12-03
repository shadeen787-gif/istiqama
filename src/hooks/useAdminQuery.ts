import { useCallback, useEffect, useRef, useState } from "react";
import { describeDbError } from "../lib/adminData";

interface QueryState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/** يشغّل دالة جلب بيانات ويرجع { data, loading, error, reload } — حالات التحميل والخطأ جاهزة للصفحات. */
export function useAdminQuery<T>(fetcher: () => Promise<T>, deps: readonly unknown[] = []) {
  const [state, setState] = useState<QueryState<T>>({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    fetcherRef
      .current()
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: null });
      })
      .catch((err) => {
        console.error("[admin] فشل جلب البيانات", err);
        if (!cancelled) setState({ data: null, loading: false, error: describeDbError(err) });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

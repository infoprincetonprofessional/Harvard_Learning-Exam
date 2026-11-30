import { useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

/**
 * Syncs a view/tab/modal identifier with a URL query parameter so browser Back/Forward
 * returns to the exact previous in-app screen or closes the open modal instead of leaving the page.
 */
export function useUrlParam(paramName, defaultValue = '') {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

  const value = searchParams.get(paramName) ?? defaultValue;

  const setParam = useCallback(
    (nextValue, { replace = false } = {}) => {
      const nextParams = new URLSearchParams(location.search);
      const isClearing =
        nextValue === null ||
        nextValue === undefined ||
        nextValue === '' ||
        nextValue === defaultValue;

      if (isClearing) {
        nextParams.delete(paramName);
      } else {
        nextParams.set(paramName, String(nextValue));
      }

      const nextSearch = nextParams.toString();
      const target = `${location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
      const current = `${location.pathname}${location.search}`;

      if (target === current) return;

      // Pop history entry when closing a modal that was pushed by this hook
      if (isClearing && !replace && location.state?.__pushedParam === paramName) {
        navigate(-1);
        return;
      }

      navigate(target, {
        replace,
        state: isClearing
          ? location.state
          : { ...(location.state || {}), __pushedParam: paramName },
      });
    },
    [paramName, defaultValue, location.pathname, location.search, location.state, navigate]
  );

  return [value, setParam];
}


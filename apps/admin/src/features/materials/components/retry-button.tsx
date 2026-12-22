import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';

/**
 * **Reintentar** in the notice of a failed read. It keeps the focus while the
 * retry runs. When the retry works the notice goes away, and a button that
 * still has the focus hands it to `nextFocusId`, so a keyboard user keeps a
 * place on the page.
 */
export function RetryButton({
  retry,
  loading,
  nextFocusId,
}: {
  retry: () => void;
  loading: boolean;
  /** The id of the element that takes the focus. */
  nextFocusId: string;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLButtonElement>(null);
  // A layout effect cleans up before the button leaves the page.
  useLayoutEffect(() => {
    const button = ref.current;
    return () => {
      if (button && button === document.activeElement) {
        document.getElementById(nextFocusId)?.focus();
      }
    };
  }, [nextFocusId]);
  return (
    <Button ref={ref} onClick={retry} disabled={loading} focusableWhenDisabled>
      {t('materials.retry')}
    </Button>
  );
}

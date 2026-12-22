import { useEffect, useRef } from 'react';

import { Notice } from '@/shared/ui/notice';

/** Why a form did not save. It comes into view, and the focus stays where it is. */
export function SaveFailureNotice({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  return (
    <Notice ref={ref} tone="danger" role="alert" title={title}>
      <p className="notice__text">{message}</p>
    </Notice>
  );
}

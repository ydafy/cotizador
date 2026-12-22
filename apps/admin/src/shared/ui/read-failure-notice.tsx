import type { LiveRead } from '../use-live-read';
import { useStaleLabel } from '../use-stale-label';
import { Notice } from './notice';
import { RetryButton } from './retry-button';

/** What the notice needs of a read (use-live-read.ts), of one part of a page or of several. */
export type FailedRead = Pick<
  LiveRead<unknown, unknown>,
  'failures' | 'loading' | 'today' | 'retry'
> & {
  /** The last answer that worked, still on the page. */
  data: { loadedAt: Date } | null;
};

/**
 * A failed read with its **Reintentar**: the first one, or a refresh that
 * keeps the rows and says from when they are.
 */
export function ReadFailureNotice({
  read: { data, failures, loading, today, retry },
  title,
  reason,
  nextFocusId,
  role,
}: {
  read: FailedRead;
  title: string;
  reason: string;
  /** The id of the element that takes the focus when the retry works. */
  nextFocusId: string;
  /** None inside a live region, which already announces it. */
  role?: 'alert' | 'status' | undefined;
}) {
  const stale = useStaleLabel();
  return (
    <Notice
      tone="danger"
      role={role}
      title={title}
      action={
        <RetryButton
          retry={retry}
          loading={loading}
          nextFocusId={nextFocusId}
        />
      }
    >
      {/* A new element for each failure, so the same words are announced
          again, and the button beside them keeps the focus. */}
      <p key={failures} className="notice__text">
        {data ? `${reason} ${stale(data.loadedAt, today)}` : reason}
      </p>
    </Notice>
  );
}

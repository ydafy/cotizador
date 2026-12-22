import { useTranslation } from 'react-i18next';

import {
  ReadFailureNotice,
  type FailedRead,
} from '@/shared/ui/read-failure-notice';

import type { FailedPart } from '../logic/home-summary';
import type { HomeReads } from './home-view';

/** The page's heading, which takes the focus when a retry that worked had it. */
export const HOME_TITLE_ID = 'home-title';

/** Both reads as one: it retries both, and says the time of the older answer. */
const bothReads = ({ materials, mixDesigns }: HomeReads): FailedRead => ({
  today: materials.today,
  loading: materials.loading || mixDesigns.loading,
  failures: materials.failures + mixDesigns.failures,
  data:
    materials.data && mixDesigns.data
      ? materials.data.loadedAt < mixDesigns.data.loadedAt
        ? materials.data
        : mixDesigns.data
      : null,
  retry: () => {
    materials.retry();
    mixDesigns.retry();
  },
});

/** The notice of each part of Inicio that could not be read. */
export function HomeFailures({
  reads,
  parts,
}: {
  reads: HomeReads;
  parts: readonly FailedPart[];
}) {
  const { t } = useTranslation();
  const { materials, mixDesigns } = reads;
  const readOf: Record<FailedPart, FailedRead> = {
    all: bothReads(reads),
    materials,
    mixDesigns,
  };
  return parts.map((part) => {
    const read = readOf[part];
    const reason =
      part === 'mixDesigns'
        ? t(`costs.mixDesigns.errors.${mixDesigns.error ?? 'unknown'}`)
        : t(`costs.materials.errors.${materials.error ?? 'unknown'}`);
    return (
      <div key={part} className="home__notice">
        <ReadFailureNotice
          read={read}
          title={
            read.data
              ? t(`home.refreshFailed.${part}`)
              : t(`home.loadFailed.${part}`)
          }
          reason={reason}
          nextFocusId={HOME_TITLE_ID}
          role={read.data ? 'status' : 'alert'}
        />
      </div>
    );
  });
}

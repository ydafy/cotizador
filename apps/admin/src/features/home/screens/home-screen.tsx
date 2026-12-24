import { HOME_TITLE_ID } from '../components/home-failures';
import { HomeView } from '../components/home-view';
import { useHome } from '../hooks/use-home';
import { useReturnFocus } from '../hooks/use-return-focus';

/**
 * Inicio: what needs the owner's attention, the plant's figures and its
 * price changes (odd/tasks/admin-costs-screens.md, S9).
 */
export function HomeScreen({
  companyId,
  displayName,
  cameBackFrom,
}: {
  companyId: string;
  displayName: string;
  /** The id of the link that opened what the owner just closed. */
  cameBackFrom: string | undefined;
}) {
  const reads = useHome(companyId);
  const { data, error } = reads.materials;
  useReturnFocus(cameBackFrom, HOME_TITLE_ID, data !== null || error !== null);
  return <HomeView displayName={displayName} reads={reads} />;
}

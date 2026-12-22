import { HomeView } from '../components/home-view';
import { useHome } from '../hooks/use-home';

/**
 * Inicio: what needs the owner's attention, the plant's figures and its
 * price changes (odd/tasks/admin-costs-screens.md, S9).
 */
export function HomeScreen({
  companyId,
  displayName,
}: {
  companyId: string;
  displayName: string;
}) {
  return <HomeView displayName={displayName} reads={useHome(companyId)} />;
}

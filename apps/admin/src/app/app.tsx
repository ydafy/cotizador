import { HomeScreen } from '@/features/home/screens/home-screen';
import { envResult } from '@/shared/env';
import { EnvProvider } from '@/shared/env-context';
import { ConfigErrorScreen } from '@/shared/ui/config-error-screen';

/** The root: the configuration error screen when the build's variables are invalid, else the panel. */
export function App() {
  if (!envResult.ok) {
    return <ConfigErrorScreen invalidVariables={envResult.invalidVariables} />;
  }
  return (
    <EnvProvider env={envResult.env}>
      <HomeScreen />
    </EnvProvider>
  );
}

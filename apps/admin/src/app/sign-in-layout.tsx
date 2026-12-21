import { Outlet } from '@tanstack/react-router';

/**
 * `/entrar`, without the shell (design/admin-desktop/01-entrar.html). A
 * placeholder container: T3 builds the brand panel and the sign-in screens.
 */
export function SignInLayout() {
  return (
    <main className="sign-in">
      <Outlet />
    </main>
  );
}

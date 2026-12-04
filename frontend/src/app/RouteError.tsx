/** Last-resort screen when rendering throws, so the user never sees a blank page. */
import { useRouteError } from 'react-router';
import { Button } from '@/components/ui/Button';

export function RouteError() {
  const error = useRouteError();
  // Logged for developers; the user gets a plain sentence and a way out.
  console.error(error);
  return (
    <main id="main" role="alert" className="mx-auto flex max-w-md flex-col items-center gap-4 p-8 text-center">
      <h1 className="text-2xl">Something went wrong</h1>
      <p className="text-muted">The page could not be shown. Reload to try again; your saved records are not affected.</p>
      <Button onClick={() => window.location.reload()}>Reload</Button>
    </main>
  );
}

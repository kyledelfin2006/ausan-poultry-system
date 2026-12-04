/** The password page outside the app frame, so a forced change shows nothing but this form and sign out. */
import { useEffect } from 'react';
import { Link } from 'react-router';
import { useSession } from '@/auth/session';
import { Button } from '@/components/ui/Button';
import { AuthLayout } from './AuthLayout';
import { ChangePasswordForm } from './ChangePasswordForm';

export function ChangePasswordPage() {
  const { me, signOut } = useSession();
  const forced = me?.mustChangePassword ?? false;
  useEffect(() => {
    document.title = 'Change password - Ausan';
  }, []);
  return (
    <AuthLayout>
      <h1 className="text-2xl text-brand">Change password</h1>
      <p className="mt-1 mb-6 text-muted">
        {forced ? 'Choose a new password before you continue.' : `Signed in as ${me?.displayName ?? ''}.`}
      </p>
      <ChangePasswordForm />
      <div className="mt-4 flex justify-between gap-2">
        {forced ? <span /> : <Link to="/settings" className="inline-flex min-h-11 items-center font-semibold text-brand underline">Back to settings</Link>}
        <Button variant="ghost" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </AuthLayout>
  );
}

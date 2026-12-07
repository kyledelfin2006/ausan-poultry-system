/**
 * Sign in (ui-design.md §7.1): one generic message for wrong credentials, a countdown on 429, and a forced
 * password change when the profile says so.
 */
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { ApiError, describeError } from '@/api/errors';
import { safeNext } from '@/auth/guards';
import { useSession } from '@/auth/session';
import type { EndReason } from '@/auth/tokenStore';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { PasswordField, TextField } from '@/components/ui/Field';
import { useCountdown } from '@/lib/useCountdown';
import { DemoAccounts } from '@/features/demo/DemoAccounts';
import { AuthLayout } from './AuthLayout';

const schema = z.object({
  username: z.string().trim().min(1, 'Enter your username').max(50, 'Usernames are at most 50 characters'),
  password: z.string().min(1, 'Enter your password').max(128, 'Passwords are at most 128 characters'),
});
type Values = z.infer<typeof schema>;

const endMessages: Record<EndReason, string> = {
  'signed-out': 'You have signed out.',
  expired: 'Your session ended. Sign in again.',
  'password-changed': 'Password changed. Sign in with your new password.',
  'demo-reset': 'The demo data was reset to its defaults. Sign in again.',
  'demo-cleared': 'All data was cleared: every quantity and amount is now 0. Sign in again; the demo accounts and catalog are kept.',
};

export function LoginPage() {
  const { signIn, signedIn, me, endReason } = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [formError, setFormError] = useState<ApiError | Error | null>(null);
  // Which demo row started the current sign-in, so only that row shows progress.
  const [demoAccount, setDemoAccount] = useState<string | undefined>(undefined);
  const throttle = useCountdown();
  const { register, handleSubmit, formState, setFocus, setValue } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    document.title = 'Sign in - Ausan';
  }, []);

  // Already signed in (for example a second tab): go straight on.
  if (signedIn && me && !formState.isSubmitting) return <Navigate to={me.mustChangePassword ? '/change-password' : next} replace />;

  const onSubmit = handleSubmit(async ({ username, password }) => {
    setFormError(null);
    try {
      const profile = await signIn(username, password);
      navigate(profile.mustChangePassword ? '/change-password' : next, { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.status === 429) throttle.start(error.retryAfterSeconds ?? 60);
      setFormError(error instanceof Error ? error : new Error(String(error)));
      setFocus('password');
    }
  });

  const throttled = throttle.remaining > 0;
  const message =
    formError instanceof ApiError && formError.status === 401
      ? 'Wrong username or password.'
      : formError instanceof ApiError && formError.status === 429
        ? 'Too many tries. Wait before trying again.'
        : formError
          ? describeError(formError)
          : null;

  return (
    <AuthLayout>
      <h1 className="text-2xl text-brand">Sign in</h1>
      <p className="mt-1 text-muted">Ausan Poultry System</p>
      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
        {endReason && !formError ? <Alert tone="info">{endMessages[endReason]}</Alert> : null}
        {message ? (
          <Alert tone="error" requestId={formError instanceof ApiError && formError.status >= 500 ? formError.requestId : undefined}>
            {message}
          </Alert>
        ) : null}
        <TextField label="Username" autoComplete="username" autoCapitalize="none" spellCheck={false} error={formState.errors.username?.message} {...register('username')} />
        <PasswordField label="Password" autoComplete="current-password" error={formState.errors.password?.message} {...register('password')} />
        <Button type="submit" block busy={formState.isSubmitting} disabled={throttled}>
          {throttled ? `Try again in ${throttle.remaining} s` : 'Sign in'}
        </Button>
        {/* Announce the countdown once, not every second. */}
        <p className="sr-only" aria-live="polite">
          {throttled ? 'Sign in is paused. Try again in about a minute.' : ''}
        </p>
      </form>
      <DemoAccounts
        busyUsername={formState.isSubmitting ? demoAccount : undefined}
        disabled={throttled}
        onSignIn={(account) => {
          // Fill the fields visibly, then submit through the same path as typing (validation, throttle, errors).
          setDemoAccount(account.username);
          setValue('username', account.username, { shouldValidate: true });
          setValue('password', account.password, { shouldValidate: true });
          void onSubmit();
        }}
      />
    </AuthLayout>
  );
}

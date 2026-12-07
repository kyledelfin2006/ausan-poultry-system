/**
 * Change your own password. A 204 ends every session of the user on the server, so the UI signs out and asks
 * for the new password (integration-guide.md §2).
 */
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { api, call } from '@/api/client';
import { ApiError, describeError } from '@/api/errors';
import { useSession } from '@/auth/session';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { PasswordField } from '@/components/ui/Field';
import { useCountdown } from '@/lib/useCountdown';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(10, 'Use at least 10 characters').max(72, 'Use at most 72 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'The passwords do not match' })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: 'Choose a password different from the current one' });
type Values = z.infer<typeof schema>;

export function ChangePasswordForm() {
  const { endSession } = useSession();
  const [error, setError] = useState<unknown>(null);
  const throttle = useCountdown();
  const { register, handleSubmit, formState, setError: setFieldError } = useForm<Values>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setError(null);
    try {
      await call(api.POST('/api/auth/password', { body: { currentPassword, newPassword } }));
      endSession('password-changed');
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) throttle.start(e.retryAfterSeconds ?? 60);
      // Map server field errors onto the matching inputs; anything else shows at the top.
      const fields = e instanceof ApiError ? e.fieldErrors : {};
      for (const [name, message] of Object.entries(fields)) {
        if (name === 'currentPassword' || name === 'newPassword') setFieldError(name, { message });
      }
      if (Object.keys(fields).length === 0) setError(e);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {error ? (
        <Alert tone="error" requestId={error instanceof ApiError && error.status >= 500 ? error.requestId : undefined}>
          {describeError(error)}
        </Alert>
      ) : null}
      <PasswordField label="Current password" autoComplete="current-password" error={formState.errors.currentPassword?.message} {...register('currentPassword')} />
      <PasswordField
        label="New password"
        autoComplete="new-password"
        help="10 to 72 characters."
        error={formState.errors.newPassword?.message}
        {...register('newPassword')}
      />
      <PasswordField label="Repeat new password" autoComplete="new-password" error={formState.errors.confirm?.message} {...register('confirm')} />
      <p className="text-sm text-muted">Changing your password signs you out on every device.</p>
      <Button type="submit" busy={formState.isSubmitting} disabled={throttle.remaining > 0}>
        {throttle.remaining > 0 ? `Try again in ${throttle.remaining} s` : 'Change password'}
      </Button>
    </form>
  );
}

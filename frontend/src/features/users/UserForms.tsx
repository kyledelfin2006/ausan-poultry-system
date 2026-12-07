/** Add, edit and reset-password forms. The server owns the password rules and the last-owner rules. */
import { useForm } from 'react-hook-form';
import { api, call } from '@/api/client';
import type { Role, User } from '@/api/types';
import { CheckboxField, PasswordField, SelectField, TextField } from '@/components/ui/Field';
import { FormDialog } from '@/components/ui/FormDialog';
import { formError, placeError, useAdminWrite } from '@/features/admin/write';

const roles = [
  { value: 'ASSISTANT', label: 'Assistant (records purchases and deliveries)' },
  { value: 'OWNER', label: 'Owner (everything, with cost and profit)' },
];

const passwordRules = {
  validate: (value: string) => (value.length >= 10 && value.length <= 72) || 'Use 10 to 72 characters',
};

const displayNameRules = {
  validate: (value: string) => value.trim().length > 0 || 'Enter a name',
  maxLength: { value: 100, message: 'Use at most 100 characters' },
};

interface FormProps {
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function AddUserForm({ onClose, onSaved }: FormProps) {
  const write = useAdminWrite();
  const { register, handleSubmit, setError, formState } = useForm<{ username: string; displayName: string; role: Role; password: string }>({
    defaultValues: { username: '', displayName: '', role: 'ASSISTANT', password: '' },
  });
  const fields = ['username', 'displayName', 'role', 'password'] as const;

  const submit = handleSubmit(async (values) => {
    const body = { ...values, username: values.username.trim(), displayName: values.displayName.trim() };
    try {
      await write.mutateAsync(() => call(api.POST('/api/users', { body })));
      onSaved(`${body.displayName} added. Give them the password in person; they choose their own when they sign in.`);
    } catch (error) {
      placeError(error, setError, [...fields]);
    }
  });

  return (
    <FormDialog title="Add user" submitLabel="Save user" onSubmit={submit} onClose={onClose} busy={write.isPending} error={formError(write.error, [...fields])}>
      <TextField label="Display name" autoComplete="off" maxLength={100} {...register('displayName', displayNameRules)} error={formState.errors.displayName?.message} />
      <TextField
        label="Username"
        help="Used to sign in. Saved in lower case."
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={50}
        {...register('username', { validate: (value) => value.trim().length > 0 || 'Enter a username' })}
        error={formState.errors.username?.message}
      />
      <SelectField label="Role" options={roles} {...register('role')} error={formState.errors.role?.message} />
      <PasswordField label="Temporary password" help="At least 10 characters. They must replace it when they sign in." autoComplete="new-password" {...register('password', passwordRules)} error={formState.errors.password?.message} />
    </FormDialog>
  );
}

export function EditUserForm({ user, self, onClose, onSaved }: FormProps & { user: User; self: boolean }) {
  const write = useAdminWrite();
  const { register, handleSubmit, setError, formState } = useForm<{ displayName: string; role: Role; active: boolean }>({
    defaultValues: { displayName: user.displayName ?? '', role: user.role ?? 'ASSISTANT', active: user.active ?? true },
  });
  const fields = ['displayName', 'role'] as const;

  const submit = handleSubmit(async (values) => {
    const displayName = values.displayName.trim();
    // Your own account has no active box, so the flag is left as it is.
    const body = { displayName, role: values.role, ...(self ? {} : { active: values.active }) };
    try {
      await write.mutateAsync(() => call(api.PATCH('/api/users/{id}', { params: { path: { id: user.id! } }, body })));
      onSaved(`${displayName} saved.`);
    } catch (error) {
      placeError(error, setError, [...fields]);
    }
  });

  return (
    <FormDialog title={`Edit ${user.displayName}`} submitLabel="Save changes" onSubmit={submit} onClose={onClose} busy={write.isPending} error={formError(write.error, [...fields])}>
      <TextField label="Display name" autoComplete="off" maxLength={100} {...register('displayName', displayNameRules)} error={formState.errors.displayName?.message} />
      <SelectField label="Role" options={roles} {...register('role')} error={formState.errors.role?.message} />
      {self ? (
        <p className="text-sm text-muted">This is your own account, so it cannot be deactivated here.</p>
      ) : (
        <div className="flex flex-col gap-1">
          <CheckboxField label="Active" {...register('active')} />
          <p className="text-sm text-muted">Unticking signs this person out at once. Their records stay.</p>
        </div>
      )}
    </FormDialog>
  );
}

export function ResetPasswordForm({ user, onClose, onSaved }: FormProps & { user: User }) {
  const write = useAdminWrite();
  const { register, handleSubmit, setError, formState } = useForm<{ newPassword: string }>({ defaultValues: { newPassword: '' } });

  const submit = handleSubmit(async ({ newPassword }) => {
    try {
      await write.mutateAsync(() => call(api.POST('/api/users/{id}/password', { params: { path: { id: user.id! } }, body: { newPassword } })));
      onSaved(`Password reset. ${user.displayName} is signed out and must choose a new one at the next sign-in.`);
    } catch (error) {
      placeError(error, setError, ['newPassword']);
    }
  });

  return (
    <FormDialog title={`Reset password for ${user.displayName}`} submitLabel="Reset password" onSubmit={submit} onClose={onClose} busy={write.isPending} error={formError(write.error, ['newPassword'])}>
      <PasswordField label="Temporary password" help="At least 10 characters. They must replace it when they sign in." autoComplete="new-password" {...register('newPassword', passwordRules)} error={formState.errors.newPassword?.message} />
    </FormDialog>
  );
}

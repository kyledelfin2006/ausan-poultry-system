/** Shared plumbing for the owner's administration forms. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '@/api/errors';

/**
 * Runs one administrative write, then marks every cached figure stale: a renamed product or user appears on many
 * screens, and these edits are rare enough that refetching them all costs little.
 */
export function useAdminWrite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (write: () => Promise<unknown>) => write(),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

/** Puts the server's field errors on the form fields that exist. */
export function placeError<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>, fields: Path<T>[]): void {
  if (!(error instanceof ApiError)) return;
  for (const [field, message] of Object.entries(error.fieldErrors)) {
    if (fields.includes(field as Path<T>)) setError(field as Path<T>, { message });
  }
}

/**
 * The part of a failure to show above the form: nothing when every field error already sits on its field.
 *
 * @param error the failed write, or null
 * @param fields the names the form has inputs for
 * @param conflict what a `409 DATA_CONFLICT` most likely means here (the server's own text is generic)
 */
export function formError(error: unknown, fields: string[], conflict?: string): unknown {
  if (!error) return undefined;
  if (!(error instanceof ApiError)) return error;
  if (conflict && error.code === 'DATA_CONFLICT') return new ApiError(409, error.code, conflict, error.requestId, undefined);
  const names = Object.keys(error.fieldErrors);
  return names.length && names.every((name) => fields.includes(name)) ? undefined : error;
}

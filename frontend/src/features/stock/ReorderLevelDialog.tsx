/** Sets or removes one product's reorder level; a branch is low when it holds no more than this. */
import { useForm } from 'react-hook-form';
import { api, call } from '@/api/client';
import type { ProductStock } from '@/api/types';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { FormDialog } from '@/components/ui/FormDialog';
import { formError, placeError, useAdminWrite } from '@/features/admin/write';

export function ReorderLevelDialog({ product, onClose }: { product: ProductStock; onClose: () => void }) {
  const write = useAdminWrite();
  const { register, handleSubmit, setError, formState } = useForm<{ level: string }>({
    defaultValues: { level: product.reorderLevel != null ? String(product.reorderLevel) : '' },
  });
  const path = { productId: product.productId! };

  const save = async (change: () => Promise<unknown>) => {
    try {
      await write.mutateAsync(change);
      onClose();
    } catch (error) {
      placeError(error, setError, ['level']);
    }
  };

  const submit = handleSubmit((values) =>
    save(() => call(api.PUT('/api/stock/reorder-levels/{productId}', { params: { path }, body: { level: Number(values.level) } }))),
  );

  return (
    <FormDialog
      title={`Reorder level for ${product.productName}`}
      submitLabel="Save level"
      onSubmit={submit}
      onClose={onClose}
      busy={write.isPending}
      error={formError(write.error, ['level'])}
      extra={
        product.reorderLevel != null ? (
          <Button variant="ghost" disabled={write.isPending} onClick={() => void save(() => call(api.DELETE('/api/stock/reorder-levels/{productId}', { params: { path } })))}>
            Remove level
          </Button>
        ) : undefined
      }
    >
      <TextField
        label={`Reorder at (${product.unit})`}
        inputMode="numeric"
        autoComplete="off"
        maxLength={12}
        help="A branch holding this many or fewer is marked low."
        {...register('level', { validate: (value) => /^\d+$/.test(value) || 'Enter a whole number, 0 or more' })}
        error={formState.errors.level?.message}
      />
    </FormDialog>
  );
}

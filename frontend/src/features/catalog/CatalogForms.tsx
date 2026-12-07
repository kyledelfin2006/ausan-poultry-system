/**
 * Create and edit forms for products, packages and branches (owner only). Records are deactivated, never deleted,
 * and a package's contents are fixed once created because deliveries keep a copy of them.
 */
import type { ComponentProps } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useForm } from 'react-hook-form';
import { api, call } from '@/api/client';
import type { Branch, Product, SalesPackage } from '@/api/types';
import { Button } from '@/components/ui/Button';
import { CheckboxField, SelectField, TextField } from '@/components/ui/Field';
import { FormDialog } from '@/components/ui/FormDialog';
import { formError, placeError, useAdminWrite } from '@/features/admin/write';
import { toMoneyInput } from '@/lib/money';
import { formatQuantity } from '@/lib/numbers';

const NAME_TAKEN = 'That name or code is probably already taken. Choose another.';

interface FormProps<T> {
  /** The record being edited; absent when creating. */
  record?: T;
  onClose: () => void;
  /** Called with a sentence to show once the server has saved. */
  onSaved: (message: string) => void;
}

function required(label: string, max: number) {
  return {
    validate: (value: string) => value.trim().length > 0 || `Enter ${label}`,
    maxLength: { value: max, message: `Use at most ${max} characters` },
  };
}

function ActiveField({ what, ...input }: { what: string } & ComponentProps<'input'>) {
  return (
    <div className="flex flex-col gap-1">
      <CheckboxField label="Active" {...input} />
      <p className="text-sm text-muted">Untick to stop offering this {what}. Its history stays.</p>
    </div>
  );
}

interface ProductValues {
  name: string;
  unit: string;
  defaultPrice: string;
  active: boolean;
}

export function ProductForm({ record, onClose, onSaved }: FormProps<Product>) {
  const write = useAdminWrite();
  const { register, handleSubmit, setError, formState } = useForm<ProductValues>({
    defaultValues: {
      name: record?.name ?? '',
      unit: record?.unit ?? '',
      defaultPrice: record?.defaultPrice != null ? String(record.defaultPrice) : '',
      active: record?.active ?? true,
    },
  });
  const fields = ['name', 'unit', 'defaultPrice'] as const;

  const submit = handleSubmit(async (values) => {
    const typed = values.defaultPrice.trim();
    const price = typed ? toMoneyInput(typed) : null;
    const body = { name: values.name.trim(), unit: values.unit.trim(), ...(price !== null ? { defaultPrice: Number(price) } : {}) };
    try {
      await write.mutateAsync(() =>
        record
          ? call(api.PATCH('/api/products/{id}', { params: { path: { id: record.id! } }, body: { ...body, active: values.active } }))
          : call(api.POST('/api/products', { body })),
      );
      onSaved(`${body.name} saved.`);
    } catch (error) {
      placeError(error, setError, [...fields]);
    }
  });

  return (
    <FormDialog
      title={record ? `Edit ${record.name}` : 'Add product'}
      submitLabel={record ? 'Save changes' : 'Save product'}
      onSubmit={submit}
      onClose={onClose}
      busy={write.isPending}
      error={formError(write.error, [...fields], NAME_TAKEN)}
    >
      <TextField label="Name" maxLength={120} autoComplete="off" {...register('name', required('a name', 120))} error={formState.errors.name?.message} />
      <TextField label="Counted in" help="Such as pc, head or sack." maxLength={20} autoComplete="off" {...register('unit', required('a unit', 20))} error={formState.errors.unit?.message} />
      <TextField
        label="Default price (₱)"
        inputMode="decimal"
        autoComplete="off"
        maxLength={16}
        help={record?.defaultPrice != null ? 'A price can be changed but not removed.' : 'Optional.'}
        {...register('defaultPrice', {
          validate: (value) => {
            // A PATCH without the field keeps the old price, so an emptied box would silently change nothing.
            if (!value.trim()) return record?.defaultPrice == null || 'Enter a price';
            return toMoneyInput(value) !== null || 'Enter an amount with at most 2 decimals';
          },
        })}
        error={formState.errors.defaultPrice?.message}
      />
      {record ? <ActiveField what="product" {...register('active')} /> : null}
    </FormDialog>
  );
}

interface BranchValues {
  name: string;
  active: boolean;
}

export function BranchForm({ record, onClose, onSaved }: FormProps<Branch>) {
  const write = useAdminWrite();
  const { register, handleSubmit, setError, formState } = useForm<BranchValues>({
    defaultValues: { name: record?.name ?? '', active: record?.active ?? true },
  });

  const submit = handleSubmit(async (values) => {
    const name = values.name.trim();
    try {
      await write.mutateAsync(() =>
        record
          ? call(api.PATCH('/api/branches/{id}', { params: { path: { id: record.id! } }, body: { name, active: values.active } }))
          : call(api.POST('/api/branches', { body: { name } })),
      );
      onSaved(`${name} saved.`);
    } catch (error) {
      placeError(error, setError, ['name']);
    }
  });

  return (
    <FormDialog
      title={record ? `Edit ${record.name}` : 'Add branch'}
      submitLabel={record ? 'Save changes' : 'Save branch'}
      onSubmit={submit}
      onClose={onClose}
      busy={write.isPending}
      error={formError(write.error, ['name'], NAME_TAKEN)}
    >
      <TextField label="Name" maxLength={80} autoComplete="off" {...register('name', required('a name', 80))} error={formState.errors.name?.message} />
      {record ? <ActiveField what="branch" {...register('active')} /> : null}
    </FormDialog>
  );
}

interface PackageValues {
  sku: string;
  name: string;
  price: string;
  active: boolean;
  items: { productId: string; quantity: string }[];
}

export function PackageForm({ record, products, onClose, onSaved }: FormProps<SalesPackage> & { products: Product[] }) {
  const write = useAdminWrite();
  const { register, handleSubmit, setError, control, getValues, formState } = useForm<PackageValues>({
    defaultValues: {
      sku: record?.sku ?? '',
      name: record?.name ?? '',
      price: record?.price != null ? String(record.price) : '',
      active: record?.active ?? true,
      items: record ? [] : [{ productId: '', quantity: '' }],
    },
  });
  const items = useFieldArray({ control, name: 'items' });
  const fields = ['sku', 'name', 'price'] as const;
  const options = products.filter((p) => p.active !== false).map((p) => ({ value: p.id!, label: `${p.name} (${p.unit})` }));

  const submit = handleSubmit(async (values) => {
    const name = values.name.trim();
    const price = Number(toMoneyInput(values.price));
    try {
      await write.mutateAsync(() =>
        record
          ? call(api.PATCH('/api/packages/{id}', { params: { path: { id: record.id! } }, body: { name, price, active: values.active } }))
          : call(
              api.POST('/api/packages', {
                body: {
                  sku: values.sku.trim(),
                  name,
                  price,
                  items: values.items.map((i) => ({ productId: Number(i.productId), quantity: Number(i.quantity) })),
                },
              }),
            ),
      );
      onSaved(`${name} saved.`);
    } catch (error) {
      placeError(error, setError, [...fields]);
    }
  });

  return (
    <FormDialog
      title={record ? `Edit ${record.name}` : 'Add package'}
      submitLabel={record ? 'Save changes' : 'Save package'}
      onSubmit={submit}
      onClose={onClose}
      busy={write.isPending}
      error={formError(write.error, [...fields], NAME_TAKEN)}
    >
      {record ? null : (
        <TextField label="Code (SKU)" help="A short unique code, such as PKG-RTL-SML." maxLength={40} autoComplete="off" {...register('sku', required('a code', 40))} error={formState.errors.sku?.message} />
      )}
      <TextField label="Name" maxLength={120} autoComplete="off" {...register('name', required('a name', 120))} error={formState.errors.name?.message} />
      <TextField
        label="Price (₱)"
        inputMode="decimal"
        autoComplete="off"
        maxLength={16}
        {...register('price', { validate: (value) => Number(toMoneyInput(value) ?? 0) > 0 || 'Enter a price above ₱0 with at most 2 decimals' })}
        error={formState.errors.price?.message}
      />

      {record ? (
        <>
          <div>
            <h3 className="text-sm font-semibold">Contents</h3>
            <ul className="text-sm">
              {(record.items ?? []).map((i) => (
                <li key={i.productId} className="flex justify-between gap-3 border-t border-border py-1.5">
                  <span>{i.productName}</span>
                  <span className="tabular">{formatQuantity(i.quantity ?? 0)}</span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted">Contents are fixed because deliveries record them. To change them, add a new package and deactivate this one.</p>
          </div>
          <ActiveField what="package" {...register('active')} />
        </>
      ) : (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-semibold">Contents</legend>
          <p className="text-sm text-muted">Contents cannot be changed after the package is added.</p>
          {items.fields.map((field, index) => (
            <div key={field.id} className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-start gap-2">
              <SelectField
                label={`Product ${index + 1}`}
                placeholder="Choose"
                options={options}
                {...register(`items.${index}.productId`, {
                  validate: (value) => {
                    if (!value) return 'Choose a product';
                    return getValues('items').findIndex((i) => i.productId === value) === index || 'Already listed';
                  },
                })}
                error={formState.errors.items?.[index]?.productId?.message}
              />
              <TextField
                label={`Quantity ${index + 1}`}
                inputMode="numeric"
                autoComplete="off"
                maxLength={7}
                {...register(`items.${index}.quantity`, {
                  validate: (value) => (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 1_000_000) || '1 to 1,000,000',
                })}
                error={formState.errors.items?.[index]?.quantity?.message}
              />
              <Button
                variant="ghost"
                size="sm"
                className="mt-6"
                aria-label={`Remove product ${index + 1}`}
                disabled={items.fields.length === 1}
                onClick={() => items.remove(index)}
              >
                <Trash2 aria-hidden className="size-4" />
              </Button>
            </div>
          ))}
          <Button variant="secondary" size="sm" className="self-start" icon={<Plus className="size-4" />} onClick={() => items.append({ productId: '', quantity: '' })}>
            Add another product
          </Button>
        </fieldset>
      )}
    </FormDialog>
  );
}

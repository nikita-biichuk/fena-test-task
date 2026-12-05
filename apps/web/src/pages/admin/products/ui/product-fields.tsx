import type { ReactNode } from 'react';
import { MAX_PRODUCT_STOCK, PRODUCT_CATEGORIES } from '@fena-test-task/shared';
import { ProductIconPicker } from '@/entities/product';
import { PRODUCT_CATEGORY_LABELS } from '@/shared/config';
import { Checkbox } from '@/shared/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { NativeSelect } from '@/shared/ui/native-select';
import { Textarea } from '@/shared/ui/textarea';
import type { FieldName, ProductFormValues } from '../model/product-form';
import { PriceFields } from './price-fields';

interface ProductFieldsProps {
  values: ProductFormValues;
  errors: Partial<Record<FieldName, string>>;
  onChange: <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) => void;
  stockHelp: ReactNode;
}

/** The fields the create and the edit dialog share. */
export function ProductFields({ values, errors, onChange, stockHelp }: ProductFieldsProps) {
  return (
    <>
      <Field data-invalid={errors.name ? true : undefined}>
        <FieldLabel htmlFor="product-name">Name</FieldLabel>
        <Input
          id="product-name"
          value={values.name}
          maxLength={120}
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          onChange={(event) => onChange('name', event.target.value)}
        />
        {errors.name ? <FieldError>{errors.name}</FieldError> : null}
      </Field>
      <Field data-invalid={errors.shortDescription ? true : undefined}>
        <FieldLabel htmlFor="product-description">Description</FieldLabel>
        <Textarea
          id="product-description"
          value={values.description}
          maxLength={500}
          aria-invalid={errors.shortDescription ? true : undefined}
          onChange={(event) => onChange('description', event.target.value)}
        />
        {errors.shortDescription ? <FieldError>{errors.shortDescription}</FieldError> : null}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="product-category">Category</FieldLabel>
          <NativeSelect
            id="product-category"
            value={values.category}
            onChange={(event) => onChange('category', event.target.value)}
          >
            <option value="">No category</option>
            {PRODUCT_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {PRODUCT_CATEGORY_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="product-icon">Icon</FieldLabel>
          <ProductIconPicker
            id="product-icon"
            value={values.icon === '' ? null : values.icon}
            onChange={(key) => onChange('icon', key ?? '')}
          />
        </Field>
      </div>

      <PriceFields
        gbp={values.gbp}
        eur={values.eur}
        errors={errors}
        onGbp={(value) => onChange('gbp', value)}
        onEur={(value) => onChange('eur', value)}
      />

      <Field data-invalid={errors.inStock ? true : undefined}>
        <FieldLabel htmlFor="product-stock">Stock available now</FieldLabel>
        <Input
          id="product-stock"
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_PRODUCT_STOCK}
          step={1}
          value={values.stock}
          aria-invalid={errors.inStock ? true : undefined}
          aria-describedby="product-stock-help"
          onChange={(event) => onChange('stock', event.target.value)}
        />
        <FieldDescription id="product-stock-help">{stockHelp}</FieldDescription>
        {errors.inStock ? <FieldError>{errors.inStock}</FieldError> : null}
      </Field>
      <div className="flex items-start gap-2">
        <Checkbox
          id="product-oversell"
          className="mt-0.5"
          checked={values.allowOversell}
          onChange={(event) => onChange('allowOversell', event.target.checked)}
        />
        <Label htmlFor="product-oversell" className="flex flex-col items-start gap-0.5 font-normal">
          <span className="font-medium">Allow selling when out of stock</span>
          <span className="text-sm text-muted-foreground">Stock may then go below zero.</span>
        </Label>
      </div>
    </>
  );
}

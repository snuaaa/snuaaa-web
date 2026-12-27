import type { ComponentProps } from 'react';
import { Field, Input, MobileInput, Textarea } from '~/components/ui';
import { useFieldContext } from './context';

type FieldProps = Pick<
  ComponentProps<typeof Field>,
  'label' | 'hint' | 'required'
> & {
  /** On the whole field; `className` goes to the input. */
  fieldClassName?: string;
};

type Bound = 'value' | 'onChange' | 'name';

/**
 * `ui/Field` and `ui/Input`, bound to the form field around them.
 *
 * Blur isn't passed to the form: values are checked on submit and change
 * (`validateAfterSubmit`), and a blur would clear an error from the server
 * before the member has changed the value.
 */
export function TextField({
  label,
  hint,
  required,
  fieldClassName,
  ...inputProps
}: FieldProps & Omit<ComponentProps<typeof Input>, Bound>) {
  const field = useFieldContext<string>();
  return (
    <Field
      label={label}
      hint={hint}
      required={required}
      error={field.state.meta.errors[0]}
      className={fieldClassName}
    >
      <Input
        {...inputProps}
        value={field.state.value}
        onChange={(e) => field.handleChange(e.target.value)}
      />
    </Field>
  );
}

/** `ui/Field` and `ui/MobileInput`, bound to the form field around them. */
export function MobileField({
  label,
  hint,
  required,
  fieldClassName,
  ...inputProps
}: FieldProps &
  Omit<ComponentProps<typeof MobileInput>, Bound | 'onValueChange'>) {
  const field = useFieldContext<string>();
  return (
    <Field
      label={label}
      hint={hint}
      required={required}
      error={field.state.meta.errors[0]}
      className={fieldClassName}
    >
      <MobileInput
        {...inputProps}
        value={field.state.value}
        onValueChange={field.handleChange}
      />
    </Field>
  );
}

/** `ui/Field` and `ui/Textarea`, bound to the form field around them. */
export function TextareaField({
  label,
  hint,
  required,
  fieldClassName,
  ...textareaProps
}: FieldProps & Omit<ComponentProps<typeof Textarea>, Bound>) {
  const field = useFieldContext<string>();
  return (
    <Field
      label={label}
      hint={hint}
      required={required}
      error={field.state.meta.errors[0]}
      className={fieldClassName}
    >
      <Textarea
        {...textareaProps}
        value={field.state.value}
        onChange={(e) => field.handleChange(e.target.value)}
      />
    </Field>
  );
}

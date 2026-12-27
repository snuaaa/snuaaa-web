import { createFormHook, revalidateLogic } from '@tanstack/react-form';
import { fieldContext, formContext } from './context';
import { MobileField, TextareaField, TextField } from './fields';

/**
 * TanStack Form with the app's fields: `<form.AppField name="...">` hands its
 * child `field.TextField`, `field.TextareaField` and `field.MobileField`.
 */
export const { useAppForm, withForm } = createFormHook({
  fieldComponents: {
    TextField,
    TextareaField,
    MobileField,
  },
  formComponents: {},
  fieldContext,
  formContext,
});

/**
 * When every form here checks its values: first on submit, then on each
 * change. Put the rules in `onDynamic` validators; `onChange` ones would show
 * errors before the first submit.
 */
export const validateAfterSubmit = revalidateLogic({
  mode: 'submit',
  modeAfterSubmission: 'change',
});

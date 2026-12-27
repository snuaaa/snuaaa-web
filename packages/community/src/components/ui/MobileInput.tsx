import type { ComponentProps } from 'react';
import { formatMobile } from '~/utils/formatMobile';
import { Input } from './Field';

type MobileInputProps = Omit<
  ComponentProps<typeof Input>,
  'type' | 'value' | 'onChange'
> & {
  value: string;
  onValueChange: (value: string) => void;
};

const digitsIn = (text: string) => text.replace(/\D/g, '').length;

/** Where the caret goes to have `count` digits before it. */
function caretAfter(value: string, count: number) {
  let index = 0;
  for (let seen = 0; index < value.length && seen < count; index += 1) {
    if (/\d/.test(value[index])) seen += 1;
  }
  return index;
}

/** A mobile number input that puts the hyphens in as the member types. */
export function MobileInput({ onValueChange, ...props }: MobileInputProps) {
  return (
    <Input
      autoComplete="tel"
      placeholder="010-0000-0000"
      {...props}
      type="tel"
      onChange={({ target }) => {
        const typed = target.value;
        const formatted = formatMobile(typed);
        if (formatted !== typed) {
          const caret = target.selectionStart ?? typed.length;
          const digits = digitsIn(typed.slice(0, caret));
          // Written here rather than left to React, which would send the
          // caret to the end when the number is edited in the middle.
          target.value = formatted;
          const next = caretAfter(formatted, digits);
          target.setSelectionRange(next, next);
        }
        onValueChange(formatted);
      }}
    />
  );
}

// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Field } from '@/ui/field';
import { MIN_PASSWORD } from './profile-form';

interface IssuedPasswordFieldProps {
  label: string;
  hint: string;
  value: string;
  onChangeText: (password: string) => void;
}

/**
 * A password the owner chooses for someone else. It stays readable because they must pass it on,
 * and it is kept out of the owner's own password manager.
 */
export function IssuedPasswordField({ hint, ...field }: IssuedPasswordFieldProps) {
  return (
    <Field
      {...field}
      hint={`At least ${MIN_PASSWORD} characters. ${hint}`}
      autoCapitalize="none"
      autoComplete="off"
      autoCorrect={false}
      spellCheck={false}
      textContentType="none"
    />
  );
}

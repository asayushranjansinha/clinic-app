// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type Answer, type FormField, MAX_ANSWER_LENGTH } from '@clinic/shared';
import { Choice } from '@/ui/choice';
import { Field } from '@/ui/field';
import { DayField } from '@/ui/moment-field';
import { ReadingField } from './reading-field';
import { readNumber, type VisitDraft } from './visit-draft';

const toOption = (value: string) => ({ value, label: value });
const YES_NO = ['Yes', 'No'].map(toOption);

interface FormFieldsProps {
  fields: readonly FormField[];
  draft: VisitDraft;
  today: string;
  onChange: (changes: Partial<VisitDraft>) => void;
}

/** Draws whichever questions a specialty asks. Nothing here knows about any one specialty. */
export function FormFields({ fields, draft, today, onChange }: FormFieldsProps) {
  const setAnswer = (key: string, answer: Answer | null) => {
    const { [key]: _, ...others } = draft.answers;
    onChange({ answers: answer === null ? others : { ...others, [key]: answer } });
  };
  return fields.map((field) => {
    const { key, label } = field;
    const answer = draft.answers[key];
    switch (field.type) {
      case 'reading':
        return (
          <ReadingField
            key={key}
            name={field.reading}
            label={label}
            values={draft.readings}
            onChange={(type, text) => onChange({ readings: { ...draft.readings, [type]: text } })}
          />
        );
      case 'text':
        return (
          <Field
            key={key}
            label={label}
            multiline={field.long ?? false}
            autoCapitalize="sentences"
            maxLength={MAX_ANSWER_LENGTH}
            value={typeof answer === 'string' ? answer : ''}
            onChangeText={(text) => setAnswer(key, text)}
          />
        );
      case 'number': {
        const text = draft.numbers[key] ?? '';
        const isWrong = text.trim() !== '' && readNumber(text, field.min, field.max) === null;
        return (
          <Field
            key={key}
            label={field.unit ? `${label} (${field.unit})` : label}
            keyboardType="decimal-pad"
            value={text}
            onChangeText={(typed) => onChange({ numbers: { ...draft.numbers, [key]: typed } })}
            {...(isWrong && { problem: 'Please check this number.' })}
          />
        );
      }
      case 'yes_no':
        return (
          <Choice
            key={key}
            label={label}
            options={YES_NO}
            selected={answer === undefined ? [] : [answer ? 'Yes' : 'No']}
            onToggle={(option) => setAnswer(key, answer === (option === 'Yes') ? null : option === 'Yes')}
          />
        );
      case 'choice':
        return (
          <Choice
            key={key}
            label={label}
            options={field.options.map(toOption)}
            selected={typeof answer === 'string' ? [answer] : []}
            onToggle={(option) => setAnswer(key, option === answer ? null : option)}
          />
        );
      case 'choices': {
        const chosen = Array.isArray(answer) ? answer : [];
        return (
          <Choice
            key={key}
            multiple
            label={label}
            options={field.options.map(toOption)}
            selected={chosen}
            onToggle={(option) =>
              setAnswer(key, chosen.includes(option) ? chosen.filter((one) => one !== option) : [...chosen, option])
            }
          />
        );
      }
      case 'date':
        return typeof answer === 'string' ? (
          <DayField key={key} label={label} value={answer} onChange={(day) => setAnswer(key, day)} />
        ) : (
          <Choice
            key={key}
            label={label}
            options={[{ value: 'choose', label: 'Choose a day' }]}
            selected={[]}
            onToggle={() => setAnswer(key, today)}
          />
        );
    }
  });
}

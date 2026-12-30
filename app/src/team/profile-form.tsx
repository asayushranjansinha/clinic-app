// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { isStaff, type Roles, specialtyName } from '@clinic/shared';
import { useClinic } from '@/api/queries';
import type { StaffMember } from '@/api/types';
import { Choice } from '@/ui/choice';
import { Field } from '@/ui/field';

export type Profile = Pick<StaffMember, 'name' | 'specialty' | 'registrationNo' | keyof Roles>;

export const MIN_PASSWORD = 10;

export const emptyProfile: Profile = {
  name: '',
  isOwner: false,
  isDoctor: false,
  isReception: false,
  specialty: null,
  registrationNo: null,
};

/** Mirrors the server's rules so that Save is offered only when it can succeed. */
export function isComplete(profile: Profile): boolean {
  if (!profile.name.trim() || !isStaff(profile)) return false;
  return !profile.isDoctor || Boolean(profile.specialty && profile.registrationNo?.trim());
}

const ROLES = [
  { value: 'isReception', label: 'Reception' },
  { value: 'isDoctor', label: 'Doctor' },
  { value: 'isOwner', label: 'Owner' },
] as const;

interface ProfileFormProps {
  profile: Profile;
  onChange: (profile: Profile) => void;
}

export function ProfileForm({ profile, onChange }: ProfileFormProps) {
  const { data: clinic } = useClinic();
  const set = (changes: Partial<Profile>) => onChange({ ...profile, ...changes });
  return (
    <>
      <Field
        label="Full name"
        autoCapitalize="words"
        autoCorrect={false}
        value={profile.name}
        onChangeText={(name) => set({ name })}
      />
      <Choice
        label="Roles"
        multiple
        options={ROLES}
        selected={ROLES.map((role) => role.value).filter((role) => profile[role])}
        onToggle={(role) => set({ [role]: !profile[role] })}
      />
      {profile.isDoctor && (
        <>
          <Choice
            label="Specialty"
            options={(clinic?.specialties ?? []).map((value) => ({ value, label: specialtyName(value) }))}
            selected={profile.specialty ? [profile.specialty] : []}
            onToggle={(specialty) => set({ specialty })}
          />
          <Field
            label="Registration number"
            autoCapitalize="characters"
            autoCorrect={false}
            hint="Printed on this doctor's prescriptions."
            value={profile.registrationNo ?? ''}
            onChangeText={(registrationNo) => set({ registrationNo })}
          />
        </>
      )}
    </>
  );
}

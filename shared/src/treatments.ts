// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

export type TreatmentStatus = 'proposed' | 'active' | 'finished' | 'stopped';

const NEXT: Record<TreatmentStatus, readonly TreatmentStatus[]> = {
  proposed: ['active', 'stopped'],
  active: ['finished', 'stopped'],
  // Both can be taken up again: patients come back, and people tap the wrong thing.
  finished: ['active'],
  stopped: ['active'],
};

export const nextTreatmentStatuses = (status: TreatmentStatus) => NEXT[status];

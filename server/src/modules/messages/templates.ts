// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/**
 * The messages the clinic sends by itself. WhatsApp only delivers wording it has approved,
 * so a changed text needs a new name and a new approval before it can be used.
 */
interface Template {
  /** The name it is registered under with WhatsApp. */
  name: string;
  /** {{1}} is the first parameter. WhatsApp allows no gap at the start or the end. */
  body: string;
  /** The same news as a notification from the app, with the same gaps. Needs no approval. */
  inApp: string;
  /** Sample values, which WhatsApp's reviewers need. */
  example: string[];
}

export const LANGUAGE = 'en';

export const TEMPLATES = {
  visit_reminder: {
    name: 'visit_reminder_v1',
    body: 'Hello {{1}}, this is a reminder of your visit to {{2}} with {{3}} on {{4}}. To change or cancel it, please call {{5}}. See you soon.',
    inApp: 'Your visit with {{3}} is on {{4}}.',
    example: ['Meera Pillai', 'Sample Clinic', 'Dr. Asha Rao', 'Friday 2 January at 10:30 AM', '+91 98000 00000'],
  },
  visit_booked: {
    name: 'visit_booked_v1',
    body: 'Hello {{1}}, your visit to {{2}} with {{3}} is booked for {{4}}. To change or cancel it, please call {{5}}. See you soon.',
    inApp: 'Your visit with {{3}} is booked for {{4}}.',
    example: ['Meera Pillai', 'Sample Clinic', 'Dr. Asha Rao', 'Friday 2 January at 10:30 AM', '+91 98000 00000'],
  },
  visit_moved: {
    name: 'visit_moved_v1',
    body: 'Hello {{1}}, your visit to {{2}} has changed. It is now with {{3}} on {{4}}. If this does not suit you, please call {{5}}. See you soon.',
    inApp: 'Your visit has changed. It is now with {{3}} on {{4}}.',
    example: ['Meera Pillai', 'Sample Clinic', 'Dr. Asha Rao', 'Monday 5 January at 4:00 PM', '+91 98000 00000'],
  },
  visit_cancelled: {
    name: 'visit_cancelled_v1',
    body: 'Hello {{1}}, your visit to {{2}} with {{3}} on {{4}} has been cancelled. To book another time, please call {{5}}. Thank you.',
    inApp: 'Your visit with {{3}} on {{4}} has been cancelled.',
    example: ['Meera Pillai', 'Sample Clinic', 'Dr. Asha Rao', 'Friday 2 January at 10:30 AM', '+91 98000 00000'],
  },
  doctor_late: {
    name: 'doctor_late_v1',
    body: 'Hello {{1}}, {{2}} at {{3}} is running about {{4}} late today, so your visit will start later than planned. We are sorry for the wait. If you have a question, please call {{5}}. Thank you.',
    inApp: '{{2}} is running about {{4}} late today, so your visit will start later than planned.',
    example: ['Meera Pillai', 'Dr. Asha Rao', 'Sample Clinic', '45 minutes', '+91 98000 00000'],
  },
  doctor_on_time: {
    name: 'doctor_on_time_v1',
    body: 'Hello {{1}}, good news: {{2}} at {{3}} is no longer running late. Please come at your original time today. If you have a question, please call {{4}}. Thank you.',
    inApp: 'Good news: {{2}} is no longer running late. Please come at your original time today.',
    example: ['Meera Pillai', 'Dr. Asha Rao', 'Sample Clinic', '+91 98000 00000'],
  },
} as const satisfies Record<string, Template>;

export type MessageKind = keyof typeof TEMPLATES;

/** Where the clinic's own name is among the parameters. */
export const clinicNameIn = (kind: MessageKind, params: string[]) =>
  params[kind === 'doctor_late' || kind === 'doctor_on_time' ? 2 : 1] ?? '';

/** The text as the patient reads it, kept as a record of what was said. */
export const render = (kind: MessageKind, params: string[]) => fill(TEMPLATES[kind].body, params);
export const renderInApp = (kind: MessageKind, params: string[]) => fill(TEMPLATES[kind].inApp, params);

const fill = (text: string, params: string[]) =>
  text.replace(/\{\{(\d+)\}\}/g, (_, position: string) => params[Number(position) - 1] ?? '');

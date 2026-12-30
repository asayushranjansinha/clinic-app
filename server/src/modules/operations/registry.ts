// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import * as access from '../access/access.operations.ts';
import * as appointments from '../appointments/appointments.operations.ts';
import * as treatments from '../clinical/treatments.operations.ts';
import * as bills from '../billing/bills.operations.ts';
import * as payments from '../billing/payments.operations.ts';
import * as clinic from '../clinic/clinic.operations.ts';
import * as files from '../files/files.operations.ts';
import * as prescriptions from '../clinical/prescriptions.operations.ts';
import { saveHistory } from '../clinical/history.operations.ts';
import { saveVisit, shareVisit } from '../clinical/visits.operations.ts';
import * as patients from '../patients/patients.operations.ts';
import { recordFollowUp } from '../recovery/recovery.operations.ts';
import * as schedule from '../schedule/schedule.operations.ts';
import * as services from '../services/services.operations.ts';
import * as staff from '../staff/staff.operations.ts';
import type { Operation } from './operation.ts';

/** Every change the app can request, by the name it sends. */
export const operations = new Map<string, Operation<any>>([
  ['add_patient', patients.addPatient],
  ['update_patient', patients.updatePatient],
  ['confirm_access', access.confirmAccess],
  ['link_record', access.linkRecord],
  ['remove_access', access.removeAccess],
  ['sign_out_patient', access.signOutPatient],
  ['save_hours', schedule.saveHours],
  ['remove_hours', schedule.removeHours],
  ['add_time_off', schedule.addTimeOff],
  ['remove_time_off', schedule.removeTimeOff],
  ['set_delay', schedule.setDelay],
  ['book_appointment', appointments.bookAppointment],
  ['move_appointment', appointments.moveAppointment],
  ['set_appointment_status', appointments.setAppointmentStatus],
  ['set_appointment_urgent', appointments.setAppointmentUrgent],
  ['save_visit', saveVisit],
  ['share_visit', shareVisit],
  ['save_history', saveHistory],
  ['issue_prescription', prescriptions.issuePrescription],
  ['add_prescription_set', prescriptions.addTemplate],
  ['remove_prescription_set', prescriptions.removeTemplate],
  ['update_file', files.updateFile],
  ['share_file', files.shareFile],
  ['remove_file', files.removeFile],
  ['remove_logo', files.removeLogo],
  ['add_treatment', treatments.addTreatment],
  ['change_treatment', treatments.changeTreatment],
  ['set_treatment_status', treatments.setTreatmentStatus],
  ['add_condition', treatments.addCondition],
  ['remove_condition', treatments.removeCondition],
  ['add_bill', bills.addBill],
  ['change_discount', bills.changeDiscount],
  ['cancel_bill', bills.cancelBill],
  ['take_payment', payments.takePayment],
  ['give_back', payments.giveBack],
  ['cancel_receipt', payments.cancelReceipt],
  ['close_cash', payments.closeCash],
  ['record_follow_up', recordFollowUp],
  ['update_clinic', clinic.updateClinic],
  ['set_specialties', clinic.setSpecialties],
  ['add_service', services.addService],
  ['update_service', services.updateService],
  ['add_staff', staff.addStaff],
  ['update_staff', staff.updateStaff],
  ['reset_staff_password', staff.resetStaffPassword],
  ['sign_out_device', staff.signOutDevice],
]);

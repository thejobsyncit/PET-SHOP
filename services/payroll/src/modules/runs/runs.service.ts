import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { DatabaseService } from '../../common/database/database.service';
import { CalculationService } from '../calculation/calculation.service';
import { CrmSyncService } from '../sync/crm-sync.service';
import { PdfService } from '../pdf/pdf.service';
import {
  PayrollRun,
  EmployeePayrollRecord,
  PayrollRunStatus,
} from '../../common/interfaces/payroll.interface';

@Injectable()
export class RunsService {
  private readonly logger = new Logger(RunsService.name);

  constructor(
    private db: DatabaseService,
    private calcService: CalculationService,
    private syncService: CrmSyncService,
    private pdfService: PdfService
  ) { }

  getAllRuns(): PayrollRun[] {
    return this.db.getRuns();
  }

  getRunById(runId: string): any {
    const run = this.db.getRunById(runId);
    if (!run) throw new NotFoundException(`Payroll run ${runId} not found`);

    const records = this.db.getRecordsByRunId(runId);
    for (const rec of records) {
      rec.daily_breakdown = this.db.getDailySnapshotsByRecordId(rec.id);
      rec.adjustments = this.db.getAdjustmentsByRecordId(rec.id);
      rec.queries = this.db.getQueriesByRecordId(rec.id);
    }

    // Department summary aggregation
    const deptSummary: Record<string, any> = {};
    for (const rec of records) {
      const dept = rec.department || 'General';
      if (!deptSummary[dept]) {
        deptSummary[dept] = {
          department: dept,
          staffCount: 0,
          workedHours: 0,
          paidLeaveHours: 0,
          unpaidLeaveHours: 0,
          absenceHours: 0,
          unresolvedCount: 0,
          netPayable: 0,
        };
      }
      deptSummary[dept].staffCount += 1;
      deptSummary[dept].workedHours += Number(rec.worked_hours || 0);
      deptSummary[dept].paidLeaveHours += Number(rec.paid_leave_hours || 0);
      deptSummary[dept].unpaidLeaveHours += Number(rec.unpaid_leave_hours || 0);
      deptSummary[dept].absenceHours += Number(rec.confirmed_absence_hours || 0);
      deptSummary[dept].netPayable += Number(rec.net_payable || 0);
      if (rec.has_unresolved_exceptions) deptSummary[dept].unresolvedCount += 1;
    }

    // Format department numbers
    const departments = Object.values(deptSummary).map((d: any) => ({
      ...d,
      workedHours: this.calcService.roundCurrency(d.workedHours),
      paidLeaveHours: this.calcService.roundCurrency(d.paidLeaveHours),
      unpaidLeaveHours: this.calcService.roundCurrency(d.unpaidLeaveHours),
      absenceHours: this.calcService.roundCurrency(d.absenceHours),
      netPayable: this.calcService.roundCurrency(d.netPayable),
    }));

    return {
      ...run,
      departments,
      records,
      auditLogs: this.db.getAuditLogs(runId),
    };
  }

  async generateOrRecalculateRun(
    payPeriod: string,
    cutoffDate?: string,
    forcedActor = 'Super Admin'
  ): Promise<any> {
    const [year, month] = payPeriod.split('-');
    const daysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();
    const effectiveCutoff = cutoffDate || `${payPeriod}-${String(Math.min(28, daysInMonth)).padStart(2, '0')}`;
    const startDate = `${payPeriod}-01`;

    let run = this.db.getRunByPeriod(payPeriod);
    const isNew = !run;
    const runId = run ? run.id : `run_${payPeriod}_${Date.now()}`;

    if (run && run.status === 'PUBLISHED') {
      throw new BadRequestException(
        `Payroll for ${payPeriod} is already PUBLISHED. Changes require an authorized retroactive correction run.`
      );
    }

    this.logger.log(`Syncing data from CRM for ${payPeriod} (01 to ${effectiveCutoff})...`);

    // Fetch employees, attendance, and leaves from sync service
    const employees = await this.syncService.syncEmployees();
    const attendance = await this.syncService.syncAttendance(startDate, effectiveCutoff);
    const leaves = await this.syncService.syncLeaves(startDate, effectiveCutoff);

    // Ensure agreements exist for employees
    const allAgreements = this.db.getAgreements();
    const agreementsMap: Record<string, any> = {};
    for (const a of allAgreements) {
      agreementsMap[a.employee_id] = a;
    }

    // Include agreements for any staff not yet synced
    for (const emp of employees) {
      if (!agreementsMap[emp.id]) {
        const newAgr = {
          id: `agr_${emp.id}`,
          employee_id: emp.id,
          employee_name: emp.name,
          department: emp.department || 'Tech',
          role: emp.role || 'Staff',
          agreement_type: 'MONTHLY_SALARIED',
          monthly_base_salary: 30000.00,
          hourly_rate: 0,
          standard_monthly_scheduled_hours: 160.00,
          standard_shift_start: '09:00',
          standard_shift_end: '17:00',
          weekly_offs: ['Saturday', 'Sunday'],
          effective_from: '2026-01-01',
          is_intern: false,
          currency: 'INR',
        };
        this.db.saveAgreement(newAgr);
        agreementsMap[emp.id] = newAgr;
      }
    }

    const employeeList = Object.values(agreementsMap);

    let totalScheduledHours = 0;
    let totalWorkedHours = 0;
    let totalPaidLeaveHours = 0;
    let totalUnpaidLeaveHours = 0;
    let totalAbsenceHours = 0;
    let totalGross = 0;
    let totalDeductions = 0;
    let totalNet = 0;

    const calculatedRecords: EmployeePayrollRecord[] = [];

    for (const agr of employeeList) {
      const empId = agr.employee_id;
      const empAttendance = attendance.filter((a) => a.employee_id === empId);
      const empLeaves = leaves.filter((l) => l.employee_id === empId);

      // Check existing record to preserve adjustments
      const existingRec = this.db.getRecordByEmployeeAndPeriod(empId, payPeriod);
      const existingAdjustments = existingRec ? this.db.getAdjustmentsByRecordId(existingRec.id) : [];

      const calcResult = this.calcService.calculateEmployeeMonth({
        employee_id: empId,
        employee_name: agr.employee_name,
        department: agr.department,
        role: agr.role,
        agreement: agr,
        pay_period: payPeriod,
        cutoff_date: effectiveCutoff,
        attendance_sessions: empAttendance,
        leave_records: empLeaves,
        adjustments: existingAdjustments,
      });

      const recId = existingRec ? existingRec.id : `rec_${runId}_${empId}`;
      const payrollRecord: EmployeePayrollRecord = {
        id: recId,
        payroll_run_id: runId,
        employee_id: empId,
        employee_name: agr.employee_name,
        department: agr.department,
        role: agr.role,
        agreement_type: agr.agreement_type,
        monthly_base_salary: calcResult.monthly_base_salary,
        scheduled_hours: calcResult.scheduled_hours,
        scheduled_minutes: calcResult.scheduled_minutes,
        worked_hours: calcResult.worked_hours,
        worked_minutes: calcResult.worked_minutes,
        paid_leave_hours: calcResult.paid_leave_hours,
        paid_leave_minutes: calcResult.paid_leave_minutes,
        unpaid_leave_hours: calcResult.unpaid_leave_hours,
        unpaid_leave_minutes: calcResult.unpaid_leave_minutes,
        confirmed_absence_hours: calcResult.confirmed_absence_hours,
        confirmed_absence_minutes: calcResult.confirmed_absence_minutes,
        unpaid_short_hours: calcResult.unpaid_short_hours,
        unpaid_short_minutes: calcResult.unpaid_short_minutes,
        regular_payable_hours: calcResult.regular_payable_hours,
        regular_payable_minutes: calcResult.regular_payable_minutes,
        earned_regular_salary: calcResult.earned_regular_salary,
        approved_additional_earnings: calcResult.approved_additional_earnings,
        reimbursements: calcResult.reimbursements,
        employee_deductions: calcResult.employee_deductions,
        net_payable: calcResult.net_payable,
        policy_used: calcResult.policy_used,
        has_unresolved_exceptions: calcResult.has_unresolved_exceptions,
        unresolved_reason: calcResult.unresolved_reason,
        status: 'DRAFT',
        payment_status: 'PENDING',
        calculation_snapshot: calcResult.calculation_inputs,
      };

      this.db.saveRecord(payrollRecord);
      this.db.saveDailySnapshots(recId, calcResult.daily_breakdown);

      calculatedRecords.push(payrollRecord);

      totalScheduledHours += payrollRecord.scheduled_hours;
      totalWorkedHours += payrollRecord.worked_hours;
      totalPaidLeaveHours += payrollRecord.paid_leave_hours;
      totalUnpaidLeaveHours += payrollRecord.unpaid_leave_hours;
      totalAbsenceHours += payrollRecord.confirmed_absence_hours;
      totalGross += payrollRecord.earned_regular_salary + payrollRecord.approved_additional_earnings + payrollRecord.reimbursements;
      totalDeductions += payrollRecord.employee_deductions;
      totalNet += payrollRecord.net_payable;
    }

    const newRun: PayrollRun = {
      id: runId,
      organization_id: 'org_josh_pets_hub',
      pay_period: payPeriod,
      cutoff_date: effectiveCutoff,
      status: run?.status === 'READY_FOR_APPROVAL' ? 'READY_FOR_APPROVAL' : 'DRAFT',
      payment_status: 'PENDING',
      total_employees: calculatedRecords.length,
      total_scheduled_hours: this.calcService.roundCurrency(totalScheduledHours),
      total_worked_hours: this.calcService.roundCurrency(totalWorkedHours),
      total_paid_leave_hours: this.calcService.roundCurrency(totalPaidLeaveHours),
      total_unpaid_leave_hours: this.calcService.roundCurrency(totalUnpaidLeaveHours),
      total_absence_hours: this.calcService.roundCurrency(totalAbsenceHours),
      total_gross_payable: this.calcService.roundCurrency(totalGross),
      total_deductions: this.calcService.roundCurrency(totalDeductions),
      total_net_payable: this.calcService.roundCurrency(totalNet),
      is_stale: false,
      stale_reason: undefined,
      last_sync_at: new Date().toISOString(),
    };

    this.db.saveRun(newRun);

    this.db.logAudit(
      runId,
      isNew ? 'CREATE_DRAFT' : 'RECALCULATE_RUN',
      forcedActor,
      run ? { net: run.total_net_payable } : null,
      { net: newRun.total_net_payable, employees: newRun.total_employees },
      isNew ? 'Initial monthly draft generated' : 'Attendance/leaves resynced and recalculated'
    );

    return this.getRunById(runId);
  }

  reviewRun(runId: string, actor: string): any {
    const run = this.db.getRunById(runId);
    if (!run) throw new NotFoundException(`Run ${runId} not found`);

    if (run.status === 'PUBLISHED') {
      throw new BadRequestException('Cannot modify a published run');
    }

    run.status = 'READY_FOR_APPROVAL';
    this.db.saveRun(run);
    this.db.logAudit(runId, 'REVIEW_RUN', actor, { status: 'DRAFT' }, { status: 'READY_FOR_APPROVAL' });
    return this.getRunById(runId);
  }

  async publishRun(runId: string, actor: string): Promise<any> {
    const run = this.db.getRunById(runId);
    if (!run) throw new NotFoundException(`Run ${runId} not found`);

    if (run.is_stale) {
      throw new BadRequestException(
        `Cannot publish stale payroll draft (${run.stale_reason || 'Underlying data changed'}). Recalculate first.`
      );
    }

    const records = this.db.getRecordsByRunId(runId);

    // Verify there are no blocking exceptions
    const unresolv = records.filter((r) => r.has_unresolved_exceptions);
    if (unresolv.length > 0) {
      throw new BadRequestException(
        `Cannot publish: ${unresolv.length} employee record(s) contain unresolved exceptions. Please resolve missing check-outs or pending leaves first.`
      );
    }

    this.logger.log(`Generating immutable snapshots and private PDFs for ${records.length} records...`);

    // Generate PDFs for all records
    for (const rec of records) {
      rec.status = 'PUBLISHED';
      rec.calculation_snapshot = {
        calculated_at: new Date().toISOString(),
        published_by: actor,
        breakdown: this.db.getDailySnapshotsByRecordId(rec.id),
        earned_regular_salary: rec.earned_regular_salary,
        net_payable: rec.net_payable,
      };

      try {
        const { filePath, relativeUrl } = await this.pdfService.generatePayslipPdf(rec, run);
        rec.pdf_path = filePath;
        rec.pdf_url = relativeUrl;
      } catch (err) {
        this.logger.error(`PDF generation warning for ${rec.employee_id}: ${err.message}`);
      }

      this.db.saveRecord(rec);
    }

    run.status = 'PUBLISHED';
    run.published_at = new Date().toISOString();
    run.published_by = actor;
    this.db.saveRun(run);

    this.db.logAudit(
      runId,
      'PUBLISH_RUN',
      actor,
      { status: run.status },
      { status: 'PUBLISHED', published_at: run.published_at }
    );

    return this.getRunById(runId);
  }

  updatePaymentStatus(runId: string, paymentStatus: 'PENDING' | 'PARTIALLY_PAID' | 'PAID', actor: string): any {
    const run = this.db.getRunById(runId);
    if (!run) throw new NotFoundException(`Run ${runId} not found`);

    const prev = run.payment_status;
    run.payment_status = paymentStatus;
    this.db.saveRun(run);

    const records = this.db.getRecordsByRunId(runId);
    for (const r of records) {
      r.payment_status = paymentStatus;
      if (paymentStatus === 'PAID') {
        r.paid_at = new Date().toISOString();
      }
      this.db.saveRecord(r);
    }

    this.db.logAudit(
      runId,
      'UPDATE_PAYMENT_STATUS',
      actor,
      { payment_status: prev },
      { payment_status: paymentStatus },
      `Reconciled by ${actor}`
    );

    return this.getRunById(runId);
  }

  markDraftStale(period: string, reason: string): boolean {
    const run = this.db.getRunByPeriod(period);
    if (run && run.status !== 'PUBLISHED') {
      run.is_stale = true;
      run.stale_reason = reason;
      this.db.saveRun(run);
      this.logger.log(`Marked payroll run ${run.id} as STALE due to: ${reason}`);
      return true;
    }
    return false;
  }

  generateRegisterCsv(runId: string): string {
    const run = this.getRunById(runId);
    const headers = [
      'Employee ID',
      'Employee Name',
      'Department',
      'Role',
      'Agreement',
      'Base Salary',
      'Scheduled Hours',
      'Worked Hours',
      'Paid Leave Hours',
      'Unpaid Leave Hours',
      'Absence Hours',
      'Short Hours',
      'Payable Hours',
      'Earned Regular Salary',
      'Additions',
      'Reimbursements',
      'Deductions',
      'Net Payable',
      'Status',
      'Payment Status',
    ];

    const rows = run.records.map((r: any) => [
      r.employee_id,
      `"${r.employee_name}"`,
      `"${r.department}"`,
      `"${r.role}"`,
      r.agreement_type,
      r.monthly_base_salary,
      r.scheduled_hours,
      r.worked_hours,
      r.paid_leave_hours,
      r.unpaid_leave_hours,
      r.confirmed_absence_hours,
      r.unpaid_short_hours,
      r.regular_payable_hours,
      r.earned_regular_salary,
      r.approved_additional_earnings,
      r.reimbursements,
      r.employee_deductions,
      r.net_payable,
      r.status,
      r.payment_status,
    ]);

    return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
  }
}

import { jsPDF } from 'jspdf';
import { payrollApi } from '../services/payrollApi.js';

export const getCurrentPayPeriod = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export const getPreviousPayPeriod = (periodStr = getCurrentPayPeriod()) => {
  const [yStr, mStr] = String(periodStr).split('-');
  let year = parseInt(yStr, 10);
  let month = parseInt(mStr, 10) - 1;
  if (month <= 0) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
};

export const getNextPayPeriod = (periodStr = getCurrentPayPeriod()) => {
  const [yStr, mStr] = String(periodStr).split('-');
  let year = parseInt(yStr, 10);
  let month = parseInt(mStr, 10) + 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
};

export const formatPayPeriodLabel = (periodStr) => {
  const [yStr, mStr] = String(periodStr).split('-');
  const d = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1, 1);
  if (Number.isNaN(d.getTime())) return periodStr;
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

const formatInr = (num) =>
  `INR ${Number(num || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const generatePayslipPdfFromData = (p) => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 40;

  // Forest Green Header Banner
  doc.setFillColor(15, 46, 35); // #0F2E23
  doc.roundedRect(margin, y, pageWidth - margin * 2, 76, 8, 8, 'F');

  doc.setTextColor(243, 206, 101); // #F3CE65 Gold
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('JOSH PETS HUB', margin + 18, y + 28);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Official Attendance & Shift-Based Salary Payslip', margin + 18, y + 48);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(formatPayPeriodLabel(p.pay_period), pageWidth - margin - 18, y + 32, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Status: ${p.run_status || 'CALCULATED'}`, pageWidth - margin - 18, y + 50, { align: 'right' });

  y += 96;

  // Employee Details Box
  doc.setFillColor(248, 250, 249);
  doc.setDrawColor(227, 235, 229);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 100, 6, 6, 'FD');

  doc.setTextColor(15, 46, 35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('EMPLOYEE DETAILS', margin + 14, y + 20);

  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Employee Name: ${p.employee_name || '-'}`, margin + 14, y + 40);
  doc.text(`Employee ID: ${p.employee_id || '-'}`, margin + 14, y + 58);
  doc.text(`Email: ${p.email || '-'}`, margin + 14, y + 76);

  const rightCol = pageWidth / 2 + 10;
  doc.text(`Department: ${p.department || '-'}`, rightCol, y + 40);
  doc.text(`Role / Designation: ${p.role || '-'}`, rightCol, y + 58);
  doc.text(`Shift Window: ${p.shift_start || '10:00'} - ${p.shift_end || '19:00'} (${p.shift_hours || 9}h/day)`, rightCol, y + 76);

  y += 120;

  // Attendance & Hours Breakdown
  doc.setTextColor(15, 46, 35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('ATTENDANCE & SHIFT HOURS SUMMARY', margin, y);
  y += 12;

  const hoursRows = [
    ['Scheduled Shift Hours', `${p.scheduled_hours || 0} hrs`],
    ['Worked Hours (from CRM Login/Logout)', `${p.worked_hours || 0} hrs`],
    ['Approved Paid Leave Hours', `${p.paid_leave_hours || 0} hrs`],
    ['Unpaid Leave (LOP) Hours', `${p.unpaid_leave_hours || 0} hrs`],
    ['Unexcused Absence Hours', `${p.confirmed_absence_hours || 0} hrs`],
    ['Total Payable Hours', `${p.regular_payable_hours || 0} hrs`],
  ];

  doc.setFontSize(9.5);
  hoursRows.forEach(([label, val], idx) => {
    const rowY = y + idx * 24;
    doc.setFillColor(idx % 2 === 0 ? 255 : 245, idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 246);
    doc.setDrawColor(229, 231, 235);
    doc.rect(margin, rowY, pageWidth - margin * 2, 24, 'FD');

    doc.setTextColor(55, 65, 81);
    doc.setFont('helvetica', idx === hoursRows.length - 1 ? 'bold' : 'normal');
    doc.text(label, margin + 12, rowY + 16);
    doc.text(val, pageWidth - margin - 12, rowY + 16, { align: 'right' });
  });

  y += hoursRows.length * 24 + 24;

  // Earnings & Net Pay Summary
  doc.setTextColor(15, 46, 35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('SALARY & EARNINGS BREAKDOWN', margin, y);
  y += 12;

  const baseSalary = Number(p.monthly_base_salary || 0);
  const netPay = Number(p.net_payable || 0);
  const deduction = Math.max(0, baseSalary - netPay);

  const salaryRows = [
    ['Monthly Base Salary', formatInr(baseSalary)],
    ['LOP / Absence / Short-Hours Adjustment', `- ${formatInr(deduction)}`],
  ];

  salaryRows.forEach(([label, val], idx) => {
    const rowY = y + idx * 26;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(229, 231, 235);
    doc.rect(margin, rowY, pageWidth - margin * 2, 26, 'FD');
    doc.setTextColor(55, 65, 81);
    doc.setFont('helvetica', 'normal');
    doc.text(label, margin + 12, rowY + 17);
    doc.text(val, pageWidth - margin - 12, rowY + 17, { align: 'right' });
  });

  y += salaryRows.length * 26;

  // Net Payable Highlight Row
  doc.setFillColor(15, 46, 35);
  doc.rect(margin, y, pageWidth - margin * 2, 34, 'F');
  doc.setTextColor(243, 206, 101);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('NET PAYABLE SALARY', margin + 12, y + 21);
  doc.text(formatInr(netPay), pageWidth - margin - 12, y + 21, { align: 'right' });

  y += 64;
  doc.setTextColor(107, 114, 128);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Generated on ${new Date().toLocaleString('en-IN')} • Josh Pets Hub HR & Payroll System (System-generated payslip)`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );

  const safeName = (p.employee_name || p.employee_id || 'Employee').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const fileName = `Payslip_${safeName}_${p.pay_period}.pdf`;
  doc.save(fileName);
  return fileName;
};

export const downloadEmployeePayslipPdf = async (employeeId, period) => {
  const res = await payrollApi.getEmployeePayslip(employeeId, period);
  if (!res?.success || !res?.payslip) {
    throw new Error(res?.message || 'Unable to fetch payslip data.');
  }
  return generatePayslipPdfFromData(res.payslip);
};

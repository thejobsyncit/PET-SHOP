import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  IndianRupee,
  FileText,
  Download,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Search,
  Filter,
  Users,
  Building,
  Eye,
  Settings,
  PlusCircle,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  AlertCircle,
  CreditCard,
  X,
  Mail,
  Phone,
  ArrowUpDown
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import { SEED_CRM_STAFF } from '../../data/crmSeedData';
import { payrollApi } from '../../services/payrollApi';
import {
  downloadEmployeePayslipPdf,
  getCurrentPayPeriod,
  getPreviousPayPeriod,
  getNextPayPeriod,
  formatPayPeriodLabel
} from '../../utils/payslipGenerator.js';

export default function SuperAdminPayrollView() {
  const currentCalendarPeriod = getCurrentPayPeriod();
  const [payPeriod, setPayPeriod] = useState('2026-11');
  const [cutoffDate, setCutoffDate] = useState('2026-11-28');
  const [loading, setLoading] = useState(false);
  const [currentRun, setCurrentRun] = useState(null);
  const [allRuns, setAllRuns] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('All');
  const [sortBy, setSortBy] = useState('name_asc');
  const [staffDirectory, setStaffDirectory] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('joshpetshub_crm_staff') || 'null');
      return Array.isArray(cached) && cached.length > 0 ? cached : SEED_CRM_STAFF;
    } catch (_) {
      return SEED_CRM_STAFF;
    }
  });
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showDailyModal, setShowDailyModal] = useState(false);
  const [showAgreementsModal, setShowAgreementsModal] = useState(false);
  const [agreements, setAgreements] = useState([]);
  const [selectedAgreement, setSelectedAgreement] = useState(null);
  const [toastMessage, setToastMessage] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [downloadingPayslipKey, setDownloadingPayslipKey] = useState('');

  const handleSelectPeriod = (nextPeriod) => {
    if (!nextPeriod || !/^\d{4}-\d{2}$/.test(nextPeriod)) return;
    setPayPeriod(nextPeriod);
    const [y, m] = nextPeriod.split('-').map(Number);
    const maxDay = new Date(y, m, 0).getDate();
    setCutoffDate(`${nextPeriod}-${String(Math.min(28, maxDay)).padStart(2, '0')}`);
  };

  const handleDownloadPayslip = async (employeeId, period) => {
    const key = `${employeeId}_${period}`;
    setDownloadingPayslipKey(key);
    try {
      const fileName = await downloadEmployeePayslipPdf(employeeId, period);
      showToast(`Downloaded ${formatPayPeriodLabel(period)} payslip (${fileName})`);
    } catch (err) {
      alert(err?.message || `Failed to download payslip for ${period}.`);
    } finally {
      setDownloadingPayslipKey('');
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4500);
  };

  const loadRunData = async (period = payPeriod) => {
    setLoading(true);
    try {
      const runsRes = await payrollApi.getRuns();
      if (runsRes.success && runsRes.runs) {
        setAllRuns(runsRes.runs);
        const matched = runsRes.runs.find((r) => r.pay_period === period);
        if (matched) {
          const runDetail = await payrollApi.getRun(matched.id);
          if (runDetail.success) {
            setCurrentRun(runDetail.run);
          }
        } else {
          setCurrentRun(null);
        }
      }
    } catch (err) {
      console.error('Error fetching payroll data:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadAgreements = async () => {
    try {
      const res = await payrollApi.getAgreements();
      if (res.success) {
        setAgreements(res.agreements || []);
      }
    } catch (e) {
      console.error('Failed to load agreements:', e);
    }
  };

  const loadStaffDirectory = async () => {
    try {
      const saTok = localStorage.getItem('joshpetshub_token');
      const saUser = JSON.parse(localStorage.getItem('joshpetshub_user') || 'null');
      const crmTok = localStorage.getItem('joshpetshub_crm_token');
      const crmUser = JSON.parse(localStorage.getItem('joshpetshub_crm_user') || 'null');
      const crmIsSuper = crmUser && (crmUser.roleId === 'crm_role_superadmin' || crmUser.email === 'superadmin@joshpetshub.com');
      const token =
        (saTok && saUser?.role === 'SUPERADMIN' ? saTok : null) ||
        (crmTok && crmIsSuper ? crmTok : null) ||
        saTok ||
        crmTok ||
        'demo-superadmin-token';
      const res = await apiRequest('/crm/admin/staff', {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        }
      }).catch(() => null);
      if (res?.success && Array.isArray(res.staff)) {
        setStaffDirectory(res.staff);
      }
    } catch (_) {}
  };

  useEffect(() => {
    loadRunData(payPeriod);
    loadAgreements();
    loadStaffDirectory();
  }, [payPeriod]);

  // Actions
  const handleGenerateOrRecalculate = async () => {
    setActionLoading(true);
    try {
      const res = await payrollApi.generateRun(payPeriod, cutoffDate);
      if (res.success) {
        showToast(res.message || 'Payroll draft calculated successfully!');
        await loadRunData(payPeriod);
      } else {
        alert(res.message || 'Failed to calculate payroll');
      }
    } catch (err) {
      alert('Error calculating payroll: ' + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleReview = async () => {
    if (!currentRun) return;
    setActionLoading(true);
    try {
      const res = await payrollApi.reviewRun(currentRun.id);
      if (res.success) {
        showToast('Payroll marked Ready for Approval');
        await loadRunData(payPeriod);
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handlePublish = async () => {
    if (!currentRun) return;
    if (
      !window.confirm(
        'Are you sure you want to approve and publish this payroll run? This will generate immutable calculation snapshots, produce private payslip PDFs, and release them to employee dashboards.'
      )
    ) {
      return;
    }
    setActionLoading(true);
    try {
      const res = await payrollApi.publishRun(currentRun.id);
      if (res.success) {
        showToast('🎉 Payroll published successfully! Payslip PDFs are now active in Employee Dashboards.');
        await loadRunData(payPeriod);
      } else {
        alert(res.message || 'Failed to publish');
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handlePaymentStatus = async (status) => {
    if (!currentRun) return;
    setActionLoading(true);
    try {
      const res = await payrollApi.updatePaymentStatus(currentRun.id, status);
      if (res.success) {
        showToast(`Payment status reconciled to ${status}`);
        await loadRunData(payPeriod);
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveAgreement = async (e) => {
    e.preventDefault();
    if (!selectedAgreement) return;
    setActionLoading(true);
    try {
      const res = await payrollApi.updateAgreement(selectedAgreement.employee_id, {
        monthly_base_salary: Number(selectedAgreement.monthly_base_salary),
        standard_monthly_scheduled_hours: Number(selectedAgreement.standard_monthly_scheduled_hours),
        agreement_type: selectedAgreement.agreement_type,
        shift_name: selectedAgreement.shift_name,
        shift_start: selectedAgreement.shift_start,
        shift_end: selectedAgreement.shift_end,
      });
      if (res.success) {
        showToast(`Salary agreement updated for ${selectedAgreement.employee_name}`);
        loadAgreements();
        setShowAgreementsModal(false);
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const staffLookup = React.useMemo(() => {
    const map = new Map();
    staffDirectory.forEach((s) => {
      if (s.id) map.set(String(s.id).toLowerCase(), s);
      if (s.employee_id) map.set(String(s.employee_id).toLowerCase(), s);
      const nm = (s.name || s.fullName || '').trim().toLowerCase();
      if (nm) map.set(`name:${nm}`, s);
    });
    return map;
  }, [staffDirectory]);

  const getStaffInfo = (r) =>
    staffLookup.get(String(r.employee_id || '').toLowerCase()) ||
    staffLookup.get(`name:${String(r.employee_name || '').trim().toLowerCase()}`) ||
    null;

  // Filter & Sort records
  const records = currentRun?.records || [];
  const filteredRecords = records
    .filter((r) => {
      const info = getStaffInfo(r);
      const q = searchTerm.toLowerCase();
      const matchSearch =
        (r.employee_name || '').toLowerCase().includes(q) ||
        (r.employee_id || '').toLowerCase().includes(q) ||
        (r.role || '').toLowerCase().includes(q) ||
        (info?.email || '').toLowerCase().includes(q) ||
        (info?.phone || '').toLowerCase().includes(q);
      const matchDept = selectedDept === 'All' || r.department === selectedDept;
      return matchSearch && matchDept;
    })
    .sort((a, b) => {
      if (sortBy === 'name_asc') return (a.employee_name || '').localeCompare(b.employee_name || '');
      if (sortBy === 'name_desc') return (b.employee_name || '').localeCompare(a.employee_name || '');
      if (sortBy === 'net_desc') return Number(b.net_payable || 0) - Number(a.net_payable || 0);
      if (sortBy === 'net_asc') return Number(a.net_payable || 0) - Number(b.net_payable || 0);
      if (sortBy === 'worked_desc') return Number(b.worked_hours || 0) - Number(a.worked_hours || 0);
      if (sortBy === 'salary_desc') return Number(b.monthly_base_salary || 0) - Number(a.monthly_base_salary || 0);
      return 0;
    });

  const uniqueDepts = ['All', ...new Set(records.map((r) => r.department).filter(Boolean))];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-fadeIn text-slate-800">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-800 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 border border-emerald-600 animate-slideDown">
          <CheckCircle className="w-5 h-5 text-emerald-300" />
          <span className="font-medium text-sm">{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#1D3B2E] via-[#143527] to-[#0F2E23] text-white rounded-2xl p-6 sm:p-8 shadow-xl border border-[#2B5342] flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <span className="px-3 py-1 bg-[#F3CE65]/15 text-[#F3CE65] border border-[#F3CE65]/40 text-xs font-semibold rounded-full uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Super Admin Finance & HR
            </span>
            <span className="text-xs text-[#A2C7AC]">Asia/Kolkata (IST) • Currency: INR (₹)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">Attendance-Based Monthly Payroll</h1>
          <p className="text-[#C2D3C6] text-sm mt-1 max-w-2xl">
            Calculates monthly salary strictly using verified attendance sessions, approved leave, unpaid break proration, and effective salary agreements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setShowAgreementsModal(true)}
            className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-sm font-medium rounded-xl border border-white/20 transition flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Settings className="w-4 h-4 text-[#F3CE65]" /> Salary Agreements
          </button>
          {currentRun && (
            <a
              href={payrollApi.getExportCsvUrl(currentRun.id)}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2.5 bg-[#F3CE65] hover:bg-[#E5BF54] text-slate-900 text-sm font-bold rounded-xl transition flex items-center gap-2 shadow-sm"
            >
              <Download className="w-4 h-4 text-slate-900" /> Export CSV
            </a>
          )}
        </div>
      </div>

      {/* Control Bar: Period, Cutoff, Status, Run Button */}
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Pay Period (Traverse Any Month)
            </label>
            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-full px-3 py-1 shadow-2xs">
              <button
                type="button"
                onClick={() => handleSelectPeriod(getPreviousPayPeriod(payPeriod))}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-600 transition cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="relative flex items-center gap-1.5 px-1.5">
                <Calendar className="w-4 h-4 text-[#0F2E23] shrink-0 pointer-events-none" />
                <input
                  type="month"
                  value={payPeriod}
                  max={currentCalendarPeriod}
                  onChange={(e) => handleSelectPeriod(e.target.value)}
                  className="bg-transparent text-sm font-bold text-slate-800 focus:outline-none cursor-pointer"
                />
              </div>
              <button
                type="button"
                disabled={payPeriod >= currentCalendarPeriod}
                onClick={() => handleSelectPeriod(getNextPayPeriod(payPeriod))}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-600 transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Monthly Cutoff Date
            </label>
            <div className="relative">
              <input
                type="date"
                value={cutoffDate}
                onChange={(e) => setCutoffDate(e.target.value)}
                className="pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          {currentRun && (
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                Status
              </label>
              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${currentRun.status === 'PUBLISHED'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : currentRun.status === 'READY_FOR_APPROVAL'
                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                      : 'bg-blue-100 text-blue-800 border border-blue-300'
                    }`}
                >
                  {currentRun.status === 'PUBLISHED' ? (
                    <CheckCircle className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                  {currentRun.status}
                </span>

                <span
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider ${currentRun.payment_status === 'PAID'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                >
                  {currentRun.payment_status === 'PAID' ? '✓ Paid' : 'Payment Pending'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handleGenerateOrRecalculate}
            disabled={actionLoading || (currentRun && currentRun.status === 'PUBLISHED')}
            className={`px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 shadow-sm transition cursor-pointer ${currentRun && currentRun.status === 'PUBLISHED'
              ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
              : 'bg-[#0F2E23] hover:bg-[#1a4a39] text-white'
              }`}
          >
            <RefreshCw className={`w-4 h-4 ${actionLoading ? 'animate-spin' : ''}`} />
            {!currentRun ? 'Run Now' : 'Sync & Recalculate'}
          </button>

          {currentRun && currentRun.status === 'DRAFT' && (
            <button
              onClick={handleReview}
              disabled={actionLoading}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold rounded-xl transition shadow-sm"
            >
              Mark Reviewed
            </button>
          )}

          {currentRun && currentRun.status !== 'PUBLISHED' && (
            <button
              onClick={handlePublish}
              disabled={actionLoading}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition shadow-md flex items-center gap-2"
            >
              <CheckCircle className="w-4 h-4" /> Approve & Publish
            </button>
          )}

          {currentRun && currentRun.status === 'PUBLISHED' && currentRun.payment_status !== 'PAID' && (
            <button
              onClick={() => handlePaymentStatus('PAID')}
              disabled={actionLoading}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition shadow-sm flex items-center gap-2"
            >
              <CreditCard className="w-4 h-4" /> Reconcile: Mark Paid
            </button>
          )}
        </div>
      </div>

      {/* Stale Draft Alert */}
      {currentRun?.is_stale && (
        <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-xl shadow-sm flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
            <div>
              <h4 className="text-sm font-bold text-amber-900">Payroll Draft is Stale</h4>
              <p className="text-xs text-amber-700 mt-0.5">
                {currentRun.stale_reason || 'Underlying attendance or leave records were modified in CRM after calculation.'}
              </p>
            </div>
          </div>
          <button
            onClick={handleGenerateOrRecalculate}
            disabled={actionLoading}
            className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-sm transition flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Recalculate Now
          </button>
        </div>
      )}

      {/* KPI Stat Cards */}
      {currentRun ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-[#E3EBE5] shadow-sm min-w-0 overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 text-slate-500 mb-1">
              <span className="text-xs font-semibold truncate">Total Staff</span>
              <Users className="w-4 h-4 text-[#1c4b3a] shrink-0" />
            </div>
            <div className="text-base 2xl:text-lg font-extrabold text-slate-900 tabular-nums">{currentRun.total_employees}</div>
            <div className="text-[10px] text-slate-400 mt-1 truncate">Enrolled agreements</div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#E3EBE5] shadow-sm min-w-0 overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 text-slate-500 mb-1">
              <span className="text-xs font-semibold truncate">Scheduled</span>
              <Clock className="w-4 h-4 text-blue-600 shrink-0" />
            </div>
            <div className="text-base 2xl:text-lg font-extrabold text-slate-900 tabular-nums whitespace-nowrap">{currentRun.total_scheduled_hours} hrs</div>
            <div className="text-[10px] text-slate-400 mt-1 truncate">Shift schedule</div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#E3EBE5] shadow-sm min-w-0 overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 text-slate-500 mb-1">
              <span className="text-xs font-semibold truncate">Worked Time</span>
              <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <div className="text-base 2xl:text-lg font-extrabold text-emerald-700 tabular-nums whitespace-nowrap">{currentRun.total_worked_hours} hrs</div>
            <div className="text-[10px] text-slate-400 mt-1 truncate">Clocked in CRM</div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#E3EBE5] shadow-sm min-w-0 overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 text-slate-500 mb-1">
              <span className="text-xs font-semibold truncate">Paid Leave</span>
              <CheckCircle className="w-4 h-4 text-teal-600 shrink-0" />
            </div>
            <div className="text-base 2xl:text-lg font-extrabold text-teal-700 tabular-nums whitespace-nowrap">{currentRun.total_paid_leave_hours} hrs</div>
            <div className="text-[10px] text-slate-400 mt-1 truncate">Casual / Sick</div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#E3EBE5] shadow-sm min-w-0 overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 text-slate-500 mb-1">
              <span className="text-xs font-semibold truncate">Unpaid Leave</span>
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            </div>
            <div className="text-base 2xl:text-lg font-extrabold text-amber-700 tabular-nums whitespace-nowrap">{currentRun.total_unpaid_leave_hours} hrs</div>
            <div className="text-[10px] text-slate-400 mt-1 truncate">LOP deductions</div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#E3EBE5] shadow-sm min-w-0 overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 text-slate-500 mb-1">
              <span className="text-xs font-semibold truncate">Absence</span>
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            </div>
            <div className="text-base 2xl:text-lg font-extrabold text-rose-700 tabular-nums whitespace-nowrap">{currentRun.total_absence_hours} hrs</div>
            <div className="text-[10px] text-slate-400 mt-1 truncate">Unexcused</div>
          </div>

          <div className="col-span-2 sm:col-span-2 xl:col-span-1 bg-gradient-to-br from-[#1D3B2E] to-[#0F2E23] text-white p-4 rounded-2xl shadow-md border border-[#2B5342] min-w-0 overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 text-[#C2D3C6] mb-1">
              <span className="text-xs font-semibold truncate">Total Net Pay</span>
              <IndianRupee className="w-4 h-4 text-[#F3CE65] shrink-0" />
            </div>
            <div
              className="text-base 2xl:text-lg font-extrabold text-[#F3CE65] tabular-nums leading-tight break-words"
              title={`₹ ${Number(currentRun.total_net_payable).toLocaleString('en-IN')}`}
            >
              ₹{Number(currentRun.total_net_payable).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </div>
            <div className="text-[10px] text-[#A2C7AC] mt-1 truncate">Disbursable amount</div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center">
            <Calendar className="w-10 h-10 text-slate-300 mx-auto mb-2.5" />
            <h3 className="text-lg font-bold text-slate-700">
              No Saved Payroll Run for {formatPayPeriodLabel(payPeriod)} ({payPeriod})
            </h3>
            <p className="text-slate-500 text-sm max-w-md mx-auto mt-1 mb-4">
              Click "Calculate {payPeriod} Payroll" to generate the full monthly register, or search an employee below to download their {formatPayPeriodLabel(payPeriod)} payslip directly.
            </p>
            <button
              onClick={handleGenerateOrRecalculate}
              disabled={actionLoading}
              className="px-6 py-2.5 bg-[#0F2E23] hover:bg-[#1a4a39] text-white text-sm font-bold rounded-xl shadow-md transition cursor-pointer"
            >
              Calculate {payPeriod} Payroll
            </button>
          </div>

          {/* Search & Download Individual Payslip for Selected Past/Current Month */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
              <div>
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#0F2E23]" />
                  Search & Download Payslip for {formatPayPeriodLabel(payPeriod)}
                </h3>
                <p className="text-xs text-slate-500">
                  Search any employee to calculate and download their {payPeriod} payslip PDF.
                </p>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search employee name, role, ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0F2E23]/20 w-56 sm:w-64"
                />
              </div>
            </div>
            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {agreements
                .filter((a) => {
                  const q = searchTerm.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    (a.employee_name || '').toLowerCase().includes(q) ||
                    (a.role || '').toLowerCase().includes(q) ||
                    (a.department || '').toLowerCase().includes(q) ||
                    (a.employee_id || '').toLowerCase().includes(q)
                  );
                })
                .map((agr) => (
                  <div key={agr.employee_id} className="px-6 py-3 flex items-center justify-between hover:bg-slate-50/80 transition">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{agr.employee_name}</div>
                      <div className="text-xs text-slate-500">
                        {agr.department} • {agr.role} • Shift: {agr.shift_start}–{agr.shift_end} • ₹{Number(agr.monthly_base_salary).toLocaleString('en-IN')}/mo
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadPayslip(agr.employee_id, payPeriod)}
                      disabled={downloadingPayslipKey === `${agr.employee_id}_${payPeriod}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#0F2E23] hover:bg-[#1a4a39] text-white rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {downloadingPayslipKey === `${agr.employee_id}_${payPeriod}`
                        ? 'Downloading...'
                        : `Download ${payPeriod} Payslip`}
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Department Summary Table */}
      {currentRun?.departments && currentRun.departments.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Building className="w-4 h-4 text-indigo-600" /> Department Salary & Time Summary
            </h3>
            <span className="text-xs font-medium text-slate-500">
              {currentRun.departments.length} Departments Enrolled
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase font-bold text-xs tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">Department</th>
                  <th className="px-4 py-3 text-center">Staff Count</th>
                  <th className="px-4 py-3 text-right">Worked Hours</th>
                  <th className="px-4 py-3 text-right">Paid Leave</th>
                  <th className="px-4 py-3 text-right">Unpaid LOP</th>
                  <th className="px-4 py-3 text-right">Absences</th>
                  <th className="px-4 py-3 text-center">Unresolved</th>
                  <th className="px-6 py-3 text-right">Net Payable (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {currentRun.departments.map((dept, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/80 transition">
                    <td className="px-6 py-3.5 font-bold text-slate-800">{dept.department}</td>
                    <td className="px-4 py-3.5 text-center font-semibold">{dept.staffCount}</td>
                    <td className="px-4 py-3.5 text-right font-medium">{dept.workedHours} hrs</td>
                    <td className="px-4 py-3.5 text-right font-medium text-emerald-600">{dept.paidLeaveHours} hrs</td>
                    <td className="px-4 py-3.5 text-right font-medium text-amber-600">{dept.unpaidLeaveHours} hrs</td>
                    <td className="px-4 py-3.5 text-right font-medium text-rose-600">{dept.absenceHours} hrs</td>
                    <td className="px-4 py-3.5 text-center">
                      {dept.unresolvedCount > 0 ? (
                        <span className="px-2 py-0.5 bg-rose-100 text-rose-700 rounded-full text-xs font-bold">
                          {dept.unresolvedCount} item(s)
                        </span>
                      ) : (
                        <span className="text-slate-400 font-semibold text-xs">None</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right font-bold text-slate-900">
                      ₹ {Number(dept.netPayable).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Employee Payroll Register */}
      {currentRun && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/50">
            <div>
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" /> Employee Payroll Register
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Formula: Earned Salary = Base × (Worked Minutes + Approved Paid Leave) / 9,600 Scheduled Minutes
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Month Traverser in Register */}
              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-full px-2.5 py-1 shadow-2xs" title="Switch payroll month">
                <button
                  type="button"
                  onClick={() => handleSelectPeriod(getPreviousPayPeriod(payPeriod))}
                  className="p-1 rounded-full hover:bg-slate-100 text-slate-600 transition cursor-pointer"
                  title="Previous Month"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <div className="flex items-center gap-1.5 px-1">
                  <Calendar className="w-3.5 h-3.5 text-[#0F2E23] shrink-0 pointer-events-none" />
                  <input
                    type="month"
                    value={payPeriod}
                    max={currentCalendarPeriod}
                    onChange={(e) => handleSelectPeriod(e.target.value)}
                    className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                  />
                </div>
                <button
                  type="button"
                  disabled={payPeriod >= currentCalendarPeriod}
                  onClick={() => handleSelectPeriod(getNextPayPeriod(payPeriod))}
                  className="p-1 rounded-full hover:bg-slate-100 text-slate-600 transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  title="Next Month"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search staff, email, phone..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 w-48 sm:w-56"
                />
              </div>

              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none cursor-pointer"
              >
                {uniqueDepts.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'All Departments' : d}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort payroll register"
                  className="text-xs font-medium text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="name_asc">Sort: Name (A–Z)</option>
                  <option value="name_desc">Sort: Name (Z–A)</option>
                  <option value="net_desc">Sort: Net Pay (High–Low)</option>
                  <option value="net_asc">Sort: Net Pay (Low–High)</option>
                  <option value="worked_desc">Sort: Worked Hours (High–Low)</option>
                  <option value="salary_desc">Sort: Base Salary (High–Low)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase font-bold tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">Employee</th>
                  <th className="px-3 py-3">Dept & Role</th>
                  <th className="px-3 py-3 text-right">Base Salary</th>
                  <th className="px-3 py-3 text-center">Scheduled</th>
                  <th className="px-3 py-3 text-center">Worked</th>
                  <th className="px-3 py-3 text-center">Paid Lv</th>
                  <th className="px-3 py-3 text-center">Unpaid LOP</th>
                  <th className="px-3 py-3 text-center">Absence</th>
                  <th className="px-3 py-3 text-center">Payable Hours</th>
                  <th className="px-4 py-3 text-right font-extrabold text-slate-900">Net Payable</th>
                  <th className="px-4 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((r) => {
                  const staffInfo = getStaffInfo(r);
                  return (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-900 text-sm">{r.employee_name}</div>
                      {staffInfo?.email && (
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-1">
                          <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[190px]">{staffInfo.email}</span>
                        </div>
                      )}
                      {staffInfo?.phone && (
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                          <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{staffInfo.phone}</span>
                        </div>
                      )}
                      {!staffInfo?.email && !staffInfo?.phone && (
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">{r.employee_id}</div>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="font-semibold text-slate-700">{r.role}</div>
                      <div className="text-[11px] text-slate-400">{r.department}</div>
                      {r.shift_start && (
                        <div className="text-[10px] font-semibold text-indigo-600 mt-0.5">
                          Shift: {r.shift_start}–{r.shift_end}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-right font-medium">
                      ₹ {Number(r.monthly_base_salary).toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-3.5 text-center font-medium">{r.scheduled_hours}h</td>
                    <td className="px-3 py-3.5 text-center font-medium text-emerald-700">{r.worked_hours}h</td>
                    <td className="px-3 py-3.5 text-center font-medium text-teal-700">{r.paid_leave_hours}h</td>
                    <td className="px-3 py-3.5 text-center font-medium text-amber-700">{r.unpaid_leave_hours}h</td>
                    <td className="px-3 py-3.5 text-center font-medium text-rose-700">{r.confirmed_absence_hours}h</td>
                    <td className="px-3 py-3.5 text-center font-bold text-[#1c4b3a] bg-[#F1F6F2] rounded-lg">
                      {r.regular_payable_hours} hrs
                    </td>
                    <td className="px-4 py-3.5 text-right font-extrabold text-slate-900 text-sm">
                      ₹ {Number(r.net_payable).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        <button
                          onClick={() => {
                            setSelectedRecord(r);
                            setShowDailyModal(true);
                          }}
                          title="View daily breakdown"
                          className="p-1.5 bg-slate-100 hover:bg-[#E3EBE5] text-slate-600 hover:text-[#0F2E23] rounded-lg transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPayslip(r.employee_id, payPeriod)}
                          disabled={downloadingPayslipKey === `${r.employee_id}_${payPeriod}`}
                          title={`Download ${formatPayPeriodLabel(payPeriod)} Payslip PDF`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F1F6F2] hover:bg-[#E3EBE5] text-[#0F2E23] border border-[#D4E2D8] rounded-lg text-[10px] font-bold transition cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-3 h-3" />
                          {downloadingPayslipKey === `${r.employee_id}_${payPeriod}` ? '...' : 'Payslip'}
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Daily Breakdown Modal */}
      {showDailyModal && selectedRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-scaleUp">
            <div className="px-6 py-4 bg-[#0F2E23] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-lg text-white">{selectedRecord.employee_name} — Daily Calculation Log</h3>
                <p className="text-xs text-slate-300">
                  {selectedRecord.department} • {selectedRecord.role} • Pay Period: {payPeriod}
                </p>
              </div>
              <button
                onClick={() => setShowDailyModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50 p-4 rounded-xl text-xs border border-slate-200">
                <div>
                  <span className="text-slate-400 font-semibold block">Scheduled</span>
                  <span className="text-sm font-bold text-slate-800">{selectedRecord.scheduled_hours} hrs</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">Worked Time</span>
                  <span className="text-sm font-bold text-emerald-700">
                    {Math.floor(Number(selectedRecord.worked_hours || 0))}h {Math.round((Number(selectedRecord.worked_hours || 0) % 1) * 60)}m
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">Payable Hours</span>
                  <span className="text-sm font-bold text-[#0F2E23]">{selectedRecord.regular_payable_hours} hrs</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">Hourly Rate</span>
                  <span className="text-sm font-bold text-slate-700">
                    ₹ {Number(selectedRecord.hourly_rate || (selectedRecord.monthly_base_salary / (selectedRecord.scheduled_hours || 160))).toFixed(2)}/hr
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block">Net Payable</span>
                  <span className="text-sm font-bold text-slate-900">
                    ₹ {Number(selectedRecord.net_payable).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="bg-slate-50 text-slate-700 uppercase font-bold tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Shift Window</th>
                      <th className="px-3 py-2.5">Check-In / Out</th>
                      <th className="px-3 py-2.5 text-right">Worked (Hrs & Min)</th>
                      <th className="px-3 py-2.5">Leave Status</th>
                      <th className="px-3 py-2.5 text-right">Payable (Hrs & Min)</th>
                      <th className="px-3 py-2.5 text-right">Day Pay (₹)</th>
                      <th className="px-4 py-2.5 text-center">Day Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(selectedRecord.daily_breakdown || []).map((d, i) => {
                      const rawMins = Math.max(0, Math.round(Number(d.raw_worked_minutes || 0)));
                      const payMins = Math.max(0, Math.round(Number(d.payable_minutes || 0)));
                      const rawHm = d.raw_worked_hm || `${Math.floor(rawMins / 60)}h ${String(rawMins % 60).padStart(2, '0')}m`;
                      const payHm = d.payable_hm || `${Math.floor(payMins / 60)}h ${String(payMins % 60).padStart(2, '0')}m`;
                      const hourlyRate = Number(selectedRecord.hourly_rate || (selectedRecord.monthly_base_salary / (selectedRecord.scheduled_hours || 160)));
                      const dayPay = d.daily_pay !== undefined ? Number(d.daily_pay) : ((payMins / 60) * hourlyRate);
                      return (
                        <tr key={i} className="hover:bg-slate-50/80">
                          <td className="px-4 py-2.5 font-bold text-slate-800 whitespace-nowrap">{d.date}</td>
                          <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">
                            {d.shift_start} - {d.shift_end}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 font-mono text-[11px] whitespace-nowrap">
                            {d.login_time ? new Date(d.login_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                            {' → '}
                            {d.logout_time ? new Date(d.logout_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                            <span className="text-slate-900 font-semibold">{rawHm}</span>
                            <span className="text-slate-400 text-[10px] ml-1">({rawMins}m)</span>
                          </td>
                          <td className="px-3 py-2.5">
                            {d.leave_type !== 'None' ? (
                              <span className="font-semibold text-teal-700">
                                {d.leave_type} ({d.leave_status})
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold text-slate-900 whitespace-nowrap">
                            <span>{payHm}</span>
                            <span className="text-slate-400 text-[10px] font-normal ml-1">({payMins}m)</span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-extrabold text-[#0F2E23] whitespace-nowrap">
                            ₹ {dayPay.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${d.status === 'Present'
                                ? 'bg-emerald-100 text-emerald-800'
                                : d.status.includes('Paid Leave')
                                  ? 'bg-teal-100 text-teal-800'
                                  : d.status.includes('Unpaid')
                                    ? 'bg-amber-100 text-amber-800'
                                    : d.status.includes('Absence')
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-slate-100 text-slate-600'
                                }`}
                            >
                              {d.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setShowDailyModal(false)}
                className="px-4 py-2 bg-slate-800 text-white text-xs font-bold rounded-xl hover:bg-slate-700 transition"
              >
                Close Breakdown
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Salary Agreements Modal */}
      {showAgreementsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden animate-scaleUp">
            <div className="px-6 py-4 bg-[#0F2E23] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-white">Employee Salary Agreements</h3>
                <p className="text-xs text-slate-300">Configure base salary, agreement types, and standard shift hours</p>
              </div>
              <button
                onClick={() => {
                  setShowAgreementsModal(false);
                  setSelectedAgreement(null);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 max-h-[70vh] overflow-y-auto space-y-4">
              {!selectedAgreement ? (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {agreements.map((agr) => (
                    <div
                      key={agr.id}
                      className="p-4 hover:bg-slate-50 flex items-center justify-between transition"
                    >
                      <div>
                        <div className="font-bold text-sm text-slate-900">{agr.employee_name}</div>
                        <div className="text-xs text-slate-500">
                          {agr.department} • {agr.role} • Shift: {agr.shift_start || '10:00'}–{agr.shift_end || '19:00'}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-sm font-extrabold text-slate-900">
                            ₹ {Number(agr.monthly_base_salary).toLocaleString('en-IN')}
                          </div>
                          <div className="text-[10px] text-slate-400">{agr.standard_monthly_scheduled_hours} hrs/mo</div>
                        </div>
                        <button
                          onClick={() => setSelectedAgreement({ ...agr })}
                          className="px-3 py-1.5 bg-[#F1F6F2] hover:bg-[#E3EBE5] text-[#0F2E23] text-xs font-bold rounded-lg transition cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <form onSubmit={handleSaveAgreement} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Employee</label>
                    <input
                      type="text"
                      disabled
                      value={`${selectedAgreement.employee_name} (${selectedAgreement.employee_id})`}
                      className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-sm font-semibold text-slate-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Agreement Type</label>
                    <select
                      value={selectedAgreement.agreement_type}
                      onChange={(e) =>
                        setSelectedAgreement({ ...selectedAgreement, agreement_type: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
                    >
                      <option value="MONTHLY_SALARIED">MONTHLY_SALARIED</option>
                      <option value="HOURLY">HOURLY</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Shift Start Time</label>
                      <input
                        type="time"
                        value={selectedAgreement.shift_start || '10:00'}
                        onChange={(e) =>
                          setSelectedAgreement({
                            ...selectedAgreement,
                            shift_start: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Shift End Time</label>
                      <input
                        type="time"
                        value={selectedAgreement.shift_end || '19:00'}
                        onChange={(e) =>
                          setSelectedAgreement({
                            ...selectedAgreement,
                            shift_end: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Monthly Base Salary (₹ INR)</label>
                    <input
                      type="number"
                      step="100"
                      value={selectedAgreement.monthly_base_salary}
                      onChange={(e) =>
                        setSelectedAgreement({
                          ...selectedAgreement,
                          monthly_base_salary: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Standard Monthly Scheduled Hours (Denominator)
                    </label>
                    <input
                      type="number"
                      value={selectedAgreement.standard_monthly_scheduled_hours}
                      onChange={(e) =>
                        setSelectedAgreement({
                          ...selectedAgreement,
                          standard_monthly_scheduled_hours: parseFloat(e.target.value) || 160,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSelectedAgreement(null)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="px-5 py-2 bg-[#0F2E23] hover:bg-[#1a4a39] text-white text-xs font-bold rounded-xl shadow transition cursor-pointer"
                    >
                      Save Agreement
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

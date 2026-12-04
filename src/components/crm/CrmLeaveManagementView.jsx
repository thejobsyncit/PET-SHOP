import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar, Clock, CheckCircle2, XCircle, FileText,
  Plus, X, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';
import { hrApiRequest } from '../../services/hrApi.js';

const formatShortDate = (dateStr) => {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const formatAppliedOn = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString('en-GB');
};

const CrmLeaveManagementView = ({
  isSuperAdminView = false,
  crmToken = null,
  crmUser = null,
  isDeptHead = false
}) => {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('Pending'); // 'Pending' | 'Approved' | 'Rejected' | 'All'
  const [updatingId, setUpdatingId] = useState(null);

  // Request Leave Modal (for CRM employees & dept heads)
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [leaveType, setLeaveType] = useState('Casual Leave');
  const [startDate, setStartDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [endDate, setEndDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [reason, setReason] = useState('');

  const getReqHeaders = () => {
    const token =
      crmToken ||
      localStorage.getItem('joshpetshub_crm_token') ||
      localStorage.getItem('joshpetshub_token') ||
      'demo-superadmin-token';
    return {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      }
    };
  };

  const loadLeaves = async () => {
    setLoading(true);
    try {
      const res = await hrApiRequest('/leaves', getReqHeaders());
      if (res?.success && Array.isArray(res.leaves)) {
        setLeaves(res.leaves);
      }
    } catch (_) {
      toast.error('Failed to load leave requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaves();
  }, [crmToken, crmUser?.id]);

  const handleAction = async (leaveId, nextStatus) => {
    setUpdatingId(leaveId);
    try {
      const res = await hrApiRequest(`/leaves/${leaveId}/status`, {
        ...getReqHeaders(),
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus })
      });
      if (res?.success && res.leave) {
        setLeaves((prev) => prev.map((l) => (l.id === leaveId ? res.leave : l)));
        toast.success(`Leave request ${nextStatus.toLowerCase()}.`);
      } else {
        toast.error(res?.message || 'Failed to update leave status.');
      }
    } catch (err) {
      toast.error(err?.message || 'Error updating leave status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSubmitLeave = async (e) => {
    e.preventDefault();
    if (!startDate || !endDate || !reason.trim()) {
      toast.error('Start Date, End Date, and Reason are required.');
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      toast.error('End Date cannot be before Start Date.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await hrApiRequest('/leaves', {
        ...getReqHeaders(),
        method: 'POST',
        body: JSON.stringify({
          leaveType,
          startDate,
          endDate,
          reason: reason.trim()
        })
      });
      if (res?.success && res.leave) {
        setLeaves((prev) => [res.leave, ...prev]);
        setShowRequestModal(false);
        setReason('');
        toast.success('Leave request submitted for approval!');
      } else {
        toast.error(res?.message || 'Failed to submit leave request.');
      }
    } catch (err) {
      toast.error(err?.message || 'Error submitting leave request.');
    } finally {
      setSubmitting(false);
    }
  };

  // Split leaves for Department Head (Team Approvals vs My Requests)
  const isOwnLeave = (l) =>
    crmUser &&
    (l.staffId === crmUser.id ||
      (l.email && crmUser.email && l.email.toLowerCase() === crmUser.email.toLowerCase()));

  const approvalPool = useMemo(() => {
    if (isSuperAdminView) return leaves;
    if (isDeptHead) return leaves.filter((l) => !isOwnLeave(l));
    return [];
  }, [leaves, isSuperAdminView, isDeptHead, crmUser?.id]);

  const myLeaves = useMemo(() => {
    if (isSuperAdminView) return [];
    return leaves.filter((l) => isOwnLeave(l));
  }, [leaves, isSuperAdminView, crmUser?.id]);

  const counts = useMemo(() => {
    const pending = approvalPool.filter((l) => (l.status || 'Pending') === 'Pending').length;
    const approved = approvalPool.filter((l) => l.status === 'Approved').length;
    const rejected = approvalPool.filter((l) => l.status === 'Rejected').length;
    return { Pending: pending, Approved: approved, Rejected: rejected, All: approvalPool.length };
  }, [approvalPool]);

  const filteredApprovalLeaves = useMemo(() => {
    if (activeTab === 'All') return approvalPool;
    return approvalPool.filter((l) => (l.status || 'Pending') === activeTab);
  }, [approvalPool, activeTab]);

  const getStatusPill = (status) => {
    if (status === 'Approved') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'Rejected') return 'bg-red-50 text-red-700 border-red-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  const renderApprovalCard = (lv, allowActions = true) => {
    const displayName = lv.name || 'Employee';
    const initial = displayName.charAt(0).toUpperCase();
    const status = lv.status || 'Pending';
    const dateRange =
      lv.startDate === lv.endDate
        ? formatShortDate(lv.startDate)
        : `${formatShortDate(lv.startDate)} - ${formatShortDate(lv.endDate)}`;

    return (
      <div
        key={lv.id}
        className="w-full bg-white rounded-2xl border border-gray-200/90 hover:border-blue-300 shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden"
      >
        <div className="p-5 space-y-3.5">
          {/* Header: Avatar, Name, Role, Status */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-sm font-bold shrink-0">
                {initial}
              </div>
              <div className="min-w-0">
                <p className="font-bold text-gray-900 text-sm truncate">{displayName}</p>
                <p className="text-[11px] text-gray-500 truncate">{lv.roleName || lv.department || 'Staff'}</p>
              </div>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shrink-0 ${getStatusPill(status)}`}
            >
              {status}
            </span>
          </div>

          {/* Date Range Box */}
          <div className="bg-gray-50/90 border border-gray-100 rounded-xl p-3 flex items-start gap-2.5">
            <Calendar size={15} className="text-blue-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-bold text-gray-900">{dateRange}</p>
              <p className="text-[11px] text-gray-500 mt-0.5">
                {lv.totalDays || 1} {Number(lv.totalDays) === 1 ? 'Day' : 'Days'} Total
                {lv.leaveType ? ` • ${lv.leaveType}` : ''}
              </p>
            </div>
          </div>

          {/* Reason */}
          <div>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1 mb-1">
              <FileText size={11} /> REASON
            </p>
            <div className="bg-gray-50/80 rounded-full px-3 py-1.5 text-xs text-gray-700 min-h-[28px] truncate">
              {lv.reason || 'No reason provided'}
            </div>
          </div>

          {/* Applied On & Reviewer */}
          <div className="flex items-center justify-between text-[11px] text-gray-400">
            <span className="inline-flex items-center gap-1">
              <Clock size={11} />
              Applied on {formatAppliedOn(lv.appliedOn)}
            </span>
            {lv.reviewedBy && status !== 'Pending' && (
              <span className="text-gray-500 font-medium truncate ml-2">
                {status} by {lv.reviewedBy}
              </span>
            )}
          </div>
        </div>

        {/* Approve / Reject Footer */}
        {allowActions && status === 'Pending' && (
          <div className="grid grid-cols-2 border-t border-gray-100 divide-x divide-gray-100 bg-gray-50/40">
            <button
              type="button"
              disabled={updatingId === lv.id}
              onClick={() => handleAction(lv.id, 'Rejected')}
              className="py-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer disabled:opacity-50"
            >
              <XCircle size={14} />
              Reject
            </button>
            <button
              type="button"
              disabled={updatingId === lv.id}
              onClick={() => handleAction(lv.id, 'Approved')}
              className="py-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 size={14} />
              Approve
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F2E23]">
            {isSuperAdminView
              ? 'Leave Management'
              : isDeptHead
              ? 'Department Leave Management & My Requests'
              : 'My Leave Requests'}
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            {isSuperAdminView
              ? 'Review, approve, and track employee leave requests.'
              : isDeptHead
              ? 'Approve or reject leave requests from your team, or submit your own leave request.'
              : 'Submit leave requests and track approval status from your Department Head or Super Admin.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadLeaves}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-700 transition cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          {!isSuperAdminView && (
            <button
              type="button"
              onClick={() => setShowRequestModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0F2E23] hover:bg-[#1a4a39] text-white text-xs font-semibold shadow-sm transition cursor-pointer"
            >
              <Plus size={14} />
              Request Leave
            </button>
          )}
        </div>
      </div>

      {/* Approval Grid (SuperAdmin OR Department Head) */}
      {(isSuperAdminView || isDeptHead) && (
        <div className="space-y-5">
          {/* Status Filter Tabs */}
          <div className="flex items-center gap-6 border-b border-gray-200">
            {['Pending', 'Approved', 'Rejected', 'All'].map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`pb-3 text-xs font-semibold transition border-b-2 cursor-pointer ${
                    isActive
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {tab} ({counts[tab]})
                </button>
              );
            })}
          </div>

          {loading && filteredApprovalLeaves.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-xs text-gray-400">
              Loading leave requests...
            </div>
          ) : filteredApprovalLeaves.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-sm text-gray-500">
              No {activeTab.toLowerCase()} leave requests found.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredApprovalLeaves.map((lv) => renderApprovalCard(lv, true))}
            </div>
          )}
        </div>
      )}

      {/* Employee's Own Leave Requests (shown in CRM portal) */}
      {!isSuperAdminView && (
        <div className="space-y-4">
          {isDeptHead && (
            <h3 className="text-base font-bold text-[#0F2E23] pt-2 border-t border-gray-200">
              My Leave Requests ({myLeaves.length})
            </h3>
          )}
          {myLeaves.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-sm text-gray-500">
              You have not submitted any leave requests yet. Click &ldquo;+ Request Leave&rdquo; to apply.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {myLeaves.map((lv) => renderApprovalCard(lv, false))}
            </div>
          )}
        </div>
      )}

      {/* Request Leave Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 sm:p-7 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">Request Leave</h3>
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitLeave} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                  Leave Type
                </label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-white focus:outline-none focus:border-primary"
                >
                  <option value="Casual Leave">Casual Leave</option>
                  <option value="Sick Leave">Sick Leave</option>
                  <option value="Earned Leave">Earned Leave</option>
                  <option value="Emergency Leave">Emergency Leave</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                    End Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                  Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Briefly explain the reason for your leave..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:border-primary resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="px-4 py-2 rounded-full border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-full bg-[#0F2E23] hover:bg-[#1a4a39] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit Leave Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CrmLeaveManagementView;

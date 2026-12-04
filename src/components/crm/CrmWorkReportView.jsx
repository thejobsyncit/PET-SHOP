import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText, Clock, Users, Award, ShieldAlert, Search, RefreshCw,
  Eye, MessageSquare, Send, Copy, X, CheckCircle2, Calendar,
  ChevronDown, ChevronUp, Maximize2, History, MoreVertical, Edit3, Trash2, LogOut
} from 'lucide-react';
import toast from 'react-hot-toast';
import { hrApiRequest } from '../../services/hrApi.js';

const formatTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
};

// Formatted renderer for daily work reports (supports numbered sections, bullet points & text)
const FormattedReportContent = ({ text }) => {
  if (!text) return null;
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-gray-800">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-2" />;
        }
        // Check for numbered heading: e.g. "1. Heading" or "1) Heading"
        const numMatch = trimmed.match(/^(\d+[\.\)])\s*(.*)$/);
        if (numMatch) {
          return (
            <p key={idx} className="font-bold text-gray-900 pt-2 first:pt-0">
              <span className="text-blue-600 font-bold mr-1.5">{numMatch[1]}</span>
              {numMatch[2]}
            </p>
          );
        }
        // Check for bullet points: • or - or *
        if (trimmed.startsWith('•') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          const bulletText = trimmed.replace(/^[•\-\*]\s*/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-3">
              <span className="text-blue-500 text-sm leading-none mt-0.5">•</span>
              <span className="text-gray-600 flex-1">{bulletText}</span>
            </div>
          );
        }
        // Normal text line
        return (
          <p key={idx} className="text-gray-700">
            {trimmed}
          </p>
        );
      })}
    </div>
  );
};

const CrmWorkReportView = ({
  isSuperAdminView = false,
  isTeamManagerView = false,
  crmToken = null,
  crmUser = null,
  onReportSubmitted = null,
  onSubmitAndLogout = null
}) => {
  const [managerScope, setManagerScope] = useState('team'); // 'team' | 'mine'
  const effectiveAdminView = isSuperAdminView || (isTeamManagerView && managerScope === 'team');
  const todayStr = new Date().toLocaleDateString('en-CA');
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [reports, setReports] = useState([]);
  const [pendingEmployees, setPendingEmployees] = useState([]);
  const [metrics, setMetrics] = useState({
    submittedCount: 0,
    pendingCount: 0,
    avgHoursLogged: 0,
    reviewedCount: 0
  });
  const [loading, setLoading] = useState(false);

  // Filters (SuperAdmin)
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Expanded & Modal state (SuperAdmin)
  const [expandedIds, setExpandedIds] = useState({});
  const [replyInputs, setReplyInputs] = useState({});
  const [sendingReviewId, setSendingReviewId] = useState(null);
  const [modalReport, setModalReport] = useState(null);
  const [showModalReviewBox, setShowModalReviewBox] = useState(false);

  // Employee Chat DWR State
  const [todayLoginTime, setTodayLoginTime] = useState(null);
  const [nowTime, setNowTime] = useState(() => new Date());
  const [showHistory, setShowHistory] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [editingReportId, setEditingReportId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [reportText, setReportText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (effectiveAdminView) return;
    const timer = setInterval(() => setNowTime(new Date()), 30000);
    return () => clearInterval(timer);
  }, [effectiveAdminView]);

  const getReqHeaders = () => {
    const token =
      crmToken ||
      sessionStorage.getItem('joshpetshub_crm_token') ||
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

  const loadReports = async (dateStr = selectedDate) => {
    setLoading(true);
    try {
      const scopeQuery = isTeamManagerView && !isSuperAdminView && managerScope === 'team' ? '&scope=team' : '';
      const res = await hrApiRequest(`/work-reports?date=${encodeURIComponent(dateStr)}${scopeQuery}`, getReqHeaders());
      if (res?.success) {
        setReports(Array.isArray(res.reports) ? res.reports : []);
        setPendingEmployees(Array.isArray(res.pendingEmployees) ? res.pendingEmployees : []);
        if (res.metrics) setMetrics(res.metrics);
        if (res.todayLoginTime !== undefined) setTodayLoginTime(res.todayLoginTime);
        if (onReportSubmitted && res.hasSubmittedToday !== undefined) {
          onReportSubmitted(res.hasSubmittedToday);
        }
      }
    } catch (_) {
      toast.error('Failed to load daily work reports.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports(selectedDate);
  }, [selectedDate, crmToken, crmUser?.id, managerScope]);

  const roleOptions = useMemo(() => {
    const set = new Set();
    reports.forEach((r) => {
      if (r.roleName) set.add(r.roleName);
    });
    return Array.from(set);
  }, [reports]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (roleFilter !== 'ALL' && r.roleName !== roleFilter) return false;
      if (statusFilter !== 'ALL' && (r.status || 'Pending Review') !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${r.name || ''} ${r.email || ''} ${r.title || ''} ${r.reportText || ''} ${r.roleName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reports, roleFilter, statusFilter, searchQuery]);

  const handleSendReview = async (reportId, noteText) => {
    const text = (noteText || '').trim();
    if (!text) {
      toast.error('Please enter a review message.');
      return;
    }
    setSendingReviewId(reportId);
    try {
      const res = await hrApiRequest(`/work-reports/${reportId}/review`, {
        ...getReqHeaders(),
        method: 'PUT',
        body: JSON.stringify({ reviewNote: text })
      });
      if (res?.success && res.report) {
        setReports((prev) => prev.map((r) => (r.id === reportId ? res.report : r)));
        setReplyInputs((prev) => ({ ...prev, [reportId]: '' }));
        if (modalReport?.id === reportId) setModalReport(res.report);
        setMetrics((prev) => ({
          ...prev,
          reviewedCount: prev.reviewedCount + (reports.find((r) => r.id === reportId)?.status === 'Reviewed' ? 0 : 1)
        }));
        toast.success('Review feedback sent!');
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to send review.');
    } finally {
      setSendingReviewId(null);
    }
  };

  const autoHoursWorked = useMemo(() => {
    if (!todayLoginTime) return 0.1;
    const diffMs = nowTime.getTime() - new Date(todayLoginTime).getTime();
    if (Number.isNaN(diffMs) || diffMs <= 0) return 0.1;
    return Math.max(0.1, Number((diffMs / 3600000).toFixed(1)));
  }, [todayLoginTime, nowTime]);

  const handleSubmitEmployeeReport = async (shouldLogout = false) => {
    if (!reportText.trim()) {
      toast.error('Please paste or type your daily work report first.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await hrApiRequest('/work-reports', {
        ...getReqHeaders(),
        method: 'POST',
        body: JSON.stringify({
          title: `${crmUser?.name || 'Employee'} Daily Work Report`,
          hoursLogged: autoHoursWorked,
          reportText: reportText.trim(),
          date: todayStr
        })
      });
      if (res?.success && res.report) {
        setReports((prev) => [res.report, ...prev]);
        setReportText('');
        if (onReportSubmitted) onReportSubmitted(true);
        toast.success(shouldLogout ? 'Daily Work Report submitted! Logging out...' : 'Daily Work Report sent!');
        if (shouldLogout && onSubmitAndLogout) {
          await onSubmitAndLogout();
        }
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to submit work report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEditReport = async (reportId) => {
    if (!editingText.trim()) {
      toast.error('Report text cannot be empty.');
      return;
    }
    try {
      const res = await hrApiRequest(`/work-reports/${reportId}`, {
        ...getReqHeaders(),
        method: 'PUT',
        body: JSON.stringify({ reportText: editingText.trim() })
      });
      if (res?.success && res.report) {
        setReports((prev) => prev.map((r) => (r.id === reportId ? res.report : r)));
        setEditingReportId(null);
        setEditingText('');
        toast.success('Work report updated!');
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to update report.');
    }
  };

  const handleDeleteReport = async (reportId) => {
    try {
      const res = await hrApiRequest(`/work-reports/${reportId}`, {
        ...getReqHeaders(),
        method: 'DELETE'
      });
      if (res?.success) {
        const next = reports.filter((r) => r.id !== reportId);
        setReports(next);
        setOpenMenuId(null);
        if (onReportSubmitted) {
          onReportSubmitted(next.some((r) => r.date === todayStr));
        }
        toast.success('Work report deleted.');
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to delete report.');
    }
  };

  const handleCopyReport = (r) => {
    navigator.clipboard?.writeText(`${r.title}\n\n${r.reportText}`);
    toast.success('Report copied to clipboard!');
  };

  const renderManagerScopeToggle = () => {
    if (!isTeamManagerView || isSuperAdminView) return null;
    return (
      <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl p-1 w-fit shadow-2xs">
        <button
          type="button"
          onClick={() => setManagerScope('team')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            managerScope === 'team' ? 'bg-[#0F2E23] text-white shadow-xs' : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          Team Daily Reports
        </button>
        <button
          type="button"
          onClick={() => setManagerScope('mine')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            managerScope === 'mine' ? 'bg-[#0F2E23] text-white shadow-xs' : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          My Daily Work Report
        </button>
      </div>
    );
  };

  // =========================================================================
  // EMPLOYEE VIEW (Daily Work Report Chat DWR + Auto Login/Logout Hours)
  // =========================================================================
  if (!effectiveAdminView) {
    const streamReports = showHistory
      ? reports.filter((r) => r.date !== todayStr)
      : reports.filter((r) => r.date === todayStr);

    return (
      <div className="space-y-5 animate-in fade-in duration-200">
        {renderManagerScopeToggle()}
        {/* Top Hub Header */}
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs mb-1.5">
            <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-600 font-bold">
              Work Reporting Hub
            </span>
            <span className="text-gray-500">• Share your shift updates with management</span>
          </div>
          <h2 className="text-2xl font-bold text-[#0F172A]">Daily Work Report (DWR)</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Log what you worked on, accomplishments, deliverables, metrics, and blockers for management visibility.
          </p>
        </div>

        {/* Main Chat Container */}
        <div className="bg-white rounded-3xl border border-gray-200/90 shadow-sm overflow-hidden flex flex-col">
          {/* Dark Top Bar */}
          <div className="bg-[#0B1324] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="relative w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center shrink-0">
                <MessageSquare size={18} />
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0B1324]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-white">Daily Work Report Chat</h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[10px] font-semibold border border-blue-400/30">
                    Daily Work Feed
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Paste your update below • Options: Edit &amp; Delete
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-slate-200 border border-white/10">
                <Clock size={13} />
                Target: 8.0h
              </span>
              <button
                type="button"
                onClick={() => setShowHistory((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                  showHistory
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                }`}
              >
                <History size={13} />
                {showHistory ? "Today's Stream" : 'My History'}
              </button>
            </div>
          </div>

          {/* Stream / Messages Area */}
          <div className="p-6 min-h-[280px] max-h-[420px] overflow-y-auto bg-[#FAFBFD] space-y-4">
            <div className="flex justify-center">
              <span className="px-3.5 py-1 rounded-full bg-slate-200/70 text-slate-600 text-[11px] font-semibold">
                {showHistory ? 'Past Report History' : "Today's Report Stream"}
              </span>
            </div>

            {streamReports.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-slate-200/70 text-slate-400 flex items-center justify-center">
                  <MessageSquare size={22} />
                </div>
                <p className="text-sm font-bold text-slate-700">
                  {showHistory ? 'No past work reports found.' : 'No report submitted yet today.'}
                </p>
                <p className="text-xs text-slate-400 max-w-sm">
                  Paste your daily work report into the box below and click{' '}
                  <span className="text-blue-600 font-semibold">Send Update</span> or{' '}
                  <span className="text-blue-600 font-semibold">Submit Report &amp; Logout</span> before logging out.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {streamReports.map((r) => (
                  <div
                    key={r.id}
                    className="bg-white rounded-2xl border border-gray-200/90 p-4 space-y-2.5 shadow-2xs relative"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-900">{r.name || crmUser?.name}</span>
                        <span className="text-[11px] text-gray-400">
                          {r.date} • {formatTime(r.submittedAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                          {r.hoursLogged} hrs logged
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            r.status === 'Reviewed'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {r.status || 'Pending Review'}
                        </span>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setOpenMenuId(openMenuId === r.id ? null : r.id)}
                            className="p-1 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 cursor-pointer"
                          >
                            <MoreVertical size={15} />
                          </button>
                          {openMenuId === r.id && (
                            <div className="absolute right-0 mt-1 w-32 bg-white border border-gray-200 rounded-xl shadow-lg py-1 z-20 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingReportId(r.id);
                                  setEditingText(r.reportText);
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-gray-50 flex items-center gap-2 text-gray-700 cursor-pointer"
                              >
                                <Edit3 size={12} /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteReport(r.id)}
                                className="w-full px-3 py-1.5 text-left hover:bg-red-50 flex items-center gap-2 text-red-600 cursor-pointer"
                              >
                                <Trash2 size={12} /> Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {editingReportId === r.id ? (
                      <div className="space-y-2">
                        <textarea
                          rows={4}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="w-full p-3 border border-blue-300 rounded-xl text-xs focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingReportId(null)}
                            className="px-3 py-1 rounded-full border border-gray-200 text-xs text-gray-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEditReport(r.id)}
                            className="px-3 py-1 rounded-full bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-gray-700 whitespace-pre-wrap leading-relaxed bg-gray-50/70 rounded-xl p-3">
                        {r.reportText}
                      </div>
                    )}

                    {r.reviewNote && (
                      <div className="bg-blue-50/80 border border-blue-100 rounded-xl p-3 text-xs text-blue-900">
                        <span className="font-bold">Management Review ({r.reviewedBy || 'Super Admin'}): </span>
                        {r.reviewNote}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Composer Area */}
          <div className="p-4 sm:p-5 bg-white border-t border-gray-100 space-y-3">
            <div className="border border-blue-200/80 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 rounded-2xl p-3.5 transition bg-white">
              <textarea
                rows={3}
                placeholder="Paste your daily work report here... Press Ctrl+Enter to submit & logout."
                value={reportText}
                onChange={(e) => setReportText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.ctrlKey && e.key === 'Enter') {
                    e.preventDefault();
                    handleSubmitEmployeeReport(true);
                  }
                }}
                className="w-full text-sm text-gray-800 placeholder-gray-400 focus:outline-none resize-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 mt-2 border-t border-gray-100">
                {/* Auto-calculated Login -> Logout -> Worked Hours */}
                <div className="inline-flex flex-wrap items-center gap-2.5 bg-gray-50 border border-gray-200/80 rounded-full px-3.5 py-1.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-gray-600">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Login: <strong className="text-gray-900">{todayLoginTime ? formatTime(todayLoginTime) : formatTime(nowTime.toISOString())}</strong>
                  </span>
                  <span className="text-gray-400">→</span>
                  <span className="inline-flex items-center gap-1.5 text-gray-600">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    Logout (Now): <strong className="text-gray-900">{formatTime(nowTime.toISOString())}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-600 font-semibold border border-blue-100">
                    <Clock size={12} />
                    Worked: {autoHoursWorked} hrs (Auto)
                  </span>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitEmployeeReport(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                  >
                    <Send size={13} />
                    Send Update
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitEmployeeReport(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-indigo-500 to-blue-600 hover:from-indigo-600 hover:to-blue-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer disabled:opacity-60"
                  >
                    <LogOut size={13} />
                    Submit Report &amp; Logout
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-400 px-1">
              <span>💡 Tip: Click ⋮ on any message to Edit or Delete.</span>
              <span>Ctrl + Enter to Submit &amp; Logout</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SUPER ADMIN / TEAM MANAGER VIEW (Work Reports & Shift Exit Alert)
  // =========================================================================
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {renderManagerScopeToggle()}
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-[#0F2E23]">
          {isTeamManagerView && !isSuperAdminView ? 'Team Daily Work Reports' : 'Daily Work Reports'}
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          {isTeamManagerView && !isSuperAdminView
            ? 'Review daily work submissions, hours logged, and deliverables for your department team members.'
            : 'Track all employee daily work submissions before logout, hours logged, blockers, and team deliverables.'}
        </p>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-gray-500">Reports Submitted</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{metrics.submittedCount}</p>
            <p className="text-[11px] text-emerald-600 mt-1">Logged for {selectedDate}</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <FileText size={18} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-gray-500">Pending Submissions</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{metrics.pendingCount}</p>
            <p className="text-[11px] text-amber-600 mt-1">Checked-in but not submitted</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
            <Users size={18} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-gray-500">Avg Hours Logged</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{metrics.avgHoursLogged}h</p>
            <p className="text-[11px] text-gray-400 mt-1">Target: 7.0h / day</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
            <Clock size={18} />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-gray-500">Management Reviews</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {metrics.reviewedCount} <span className="text-sm font-normal text-gray-400">/ {metrics.submittedCount}</span>
            </p>
            <p className="text-[11px] text-violet-600 mt-1">Feedback given</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-violet-50 text-violet-600 flex items-center justify-center">
            <Award size={18} />
          </div>
        </div>
      </div>

      {/* Shift Exit Alert: Checked in without Daily Work Report */}
      {pendingEmployees.length > 0 && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                <ShieldAlert size={18} />
              </div>
              <div>
                <p className="text-sm font-bold text-amber-950">
                  Attendance Recorded Without Daily Work Report ({pendingEmployees.length}{' '}
                  {pendingEmployees.length === 1 ? 'Employee' : 'Employees'})
                </p>
                <p className="text-xs text-amber-800 mt-0.5">
                  These employees logged in on {selectedDate} but have not submitted their end-of-shift Daily Work Report yet:
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
              Shift Exit Alert
            </span>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            {pendingEmployees.map((emp) => {
              const displayName = emp.name || 'Employee';
              return (
                <div
                  key={emp.staffId}
                  className="inline-flex items-center gap-2.5 bg-white border border-amber-200 rounded-full pl-2 pr-3.5 py-1.5 shadow-2xs"
                >
                  <div className="w-7 h-7 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-xs font-bold">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                  <div className="leading-tight">
                    <p className="text-xs font-bold text-gray-900">{displayName}</p>
                    <p className="text-[10px] text-amber-700">
                      {emp.roleName || 'Staff'} • In: {formatTime(emp.loginTime)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 border border-gray-200 rounded-full px-3 py-1.5 text-xs">
            <Calendar size={14} className="text-gray-400" />
            <span className="text-gray-500">Date:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="focus:outline-none text-gray-800 font-semibold"
            />
          </div>
          <button
            type="button"
            onClick={() => setSelectedDate(todayStr)}
            className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
          >
            Today
          </button>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="border border-gray-200 rounded-full px-3.5 py-1.5 text-xs bg-white text-gray-700 focus:outline-none"
          >
            <option value="ALL">All Roles / Workspaces</option>
            {roleOptions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-gray-200 rounded-full px-3.5 py-1.5 text-xs bg-white text-gray-700 focus:outline-none"
          >
            <option value="ALL">All Status</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Reviewed">Reviewed</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search name, report text, tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 border border-gray-200 rounded-full text-xs w-60 focus:outline-none focus:border-primary"
            />
          </div>
          <button
            type="button"
            onClick={() => loadReports(selectedDate)}
            className="p-2 rounded-full border border-gray-200 hover:bg-gray-50 text-gray-600 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Reports List */}
      {filteredReports.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-sm text-gray-500">
          No daily work reports submitted for {selectedDate} matching your filters.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReports.map((r) => {
            const isExpanded = Boolean(expandedIds[r.id]);
            const displayName = r.name || 'Employee';
            const roleShort = r.roleName ? r.roleName.split(' ')[0].toUpperCase() : 'TECH';
            return (
              <div
                key={r.id}
                className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 space-y-4"
              >
                {/* Top row */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-bold shrink-0">
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-gray-900 text-sm tracking-wide">{displayName}</p>
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-600 text-[10px] font-bold tracking-wider uppercase">
                          {roleShort}
                        </span>
                        <span className="text-xs text-gray-500 font-normal">
                          • {r.roleName || 'Tech Lead'}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5">{r.email}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-semibold">
                      <Clock size={13} className="text-emerald-600" />
                      {r.hoursLogged} hrs logged
                    </span>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        r.status === 'Reviewed'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-amber-50/80 text-amber-800 border border-amber-200/70'
                      }`}
                    >
                      {r.status || 'Pending Review'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setModalReport(r)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-blue-200 bg-blue-50/50 hover:bg-blue-100/60 text-blue-600 text-xs font-semibold transition cursor-pointer"
                    >
                      <Eye size={13} className="text-blue-500" />
                      View Report
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const inputEl = document.getElementById(`reply-input-${r.id}`);
                        if (inputEl) inputEl.focus();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold transition cursor-pointer"
                    >
                      <MessageSquare size={13} className="text-gray-500" />
                      Add Review
                    </button>
                  </div>
                </div>

                {/* Report Preview Box */}
                <div className="bg-[#F8FAFC] border border-gray-100 rounded-2xl p-4 sm:p-5 relative">
                  <div className="flex items-center justify-between text-[11px] text-gray-400 mb-2.5">
                    <span className="font-bold text-gray-500 uppercase tracking-wider">{displayName}</span>
                    <span>{formatTime(r.submittedAt) || '05:18 pm'}</span>
                  </div>
                  {r.title && (
                    <p className="text-xs font-bold text-gray-900 mb-2">{r.title}</p>
                  )}
                  <div className={`relative ${isExpanded ? '' : 'max-h-28 overflow-hidden'}`}>
                    <FormattedReportContent text={r.reportText} />
                    {!isExpanded && (
                      <div className="absolute inset-x-0 bottom-0 pb-1 pt-10 flex justify-center bg-gradient-to-t from-[#F8FAFC] via-[#F8FAFC]/90 to-transparent">
                        <button
                          type="button"
                          onClick={() => setModalReport(r)}
                          className="px-4 py-1.5 bg-white text-blue-600 hover:text-blue-700 text-xs font-semibold rounded-full shadow-xs border border-blue-200/90 inline-flex items-center gap-1.5 transition cursor-pointer hover:shadow-sm"
                        >
                          <Eye size={13} className="text-blue-500" />
                          Click to view full report
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Expand & Open Modal links */}
                <div className="flex items-center justify-between text-xs pt-0.5">
                  <button
                    type="button"
                    onClick={() => setExpandedIds((prev) => ({ ...prev, [r.id]: !isExpanded }))}
                    className="inline-flex items-center gap-1.5 font-semibold text-gray-700 hover:text-blue-600 cursor-pointer"
                  >
                    {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    {isExpanded ? 'Collapse' : 'Expand Inline'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalReport(r)}
                    className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    <Maximize2 size={13} />
                    Open Full Modal
                  </button>
                </div>

                {/* Existing Review */}
                {r.reviewNote && (
                  <div className="bg-blue-50/70 border border-blue-100 rounded-xl p-3 text-xs text-blue-900">
                    <span className="font-bold">Management Review ({r.reviewedBy || 'Super Admin'}): </span>
                    {r.reviewNote}
                  </div>
                )}

                {/* Quick Reply Bar */}
                <div className="flex items-center gap-2.5">
                  <input
                    id={`reply-input-${r.id}`}
                    type="text"
                    placeholder={`Reply to ${displayName} (e.g. Great work! Approved)...`}
                    value={replyInputs[r.id] || ''}
                    onChange={(e) => setReplyInputs((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSendReview(r.id, replyInputs[r.id]);
                      }
                    }}
                    className="flex-grow px-4 py-2 bg-white border border-gray-200 rounded-full text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-blue-400"
                  />
                  <button
                    type="button"
                    disabled={sendingReviewId === r.id}
                    onClick={() => handleSendReview(r.id, replyInputs[r.id])}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-blue-500 hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 transition"
                  >
                    <Send size={13} />
                    Reply
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-gray-400 pt-1 border-t border-gray-100">
                  <span>Submitted at: {formatTime(r.submittedAt) || '05:18:04 pm'}</span>
                  <span className="text-gray-500 font-medium">
                    Daily Report Chat Verified
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Report Modal */}
      {modalReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150 border border-gray-100">
            {/* Top Modal Header */}
            <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-bold shrink-0">
                  {(modalReport.name || 'E').charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-gray-900 text-sm tracking-wide">{modalReport.name}</p>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-600 text-[10px] font-bold tracking-wider uppercase">
                      {modalReport.roleName ? modalReport.roleName.split(' ')[0].toUpperCase() : 'TECH'}
                    </span>
                    <span className="text-xs text-gray-500 font-normal">
                      • {modalReport.roleName || 'Tech Lead'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">{modalReport.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyReport(modalReport)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50 transition cursor-pointer"
                >
                  <Copy size={13} className="text-gray-500" />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalReport(null);
                    setShowModalReviewBox(false);
                  }}
                  className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Sub-Header Row */}
            <div className="px-6 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs bg-white">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-gray-600 font-medium">
                  <Calendar size={14} className="text-gray-400" />
                  Date: {modalReport.date}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-medium text-xs">
                  <Clock size={13} className="text-emerald-600" />
                  {modalReport.hoursLogged} hrs logged
                </span>
              </div>

              <span
                className={`px-3.5 py-1 rounded-full text-xs font-semibold ${
                  modalReport.status === 'Reviewed'
                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                    : 'bg-amber-50/80 text-amber-800 border border-amber-200/70'
                }`}
              >
                {modalReport.status === 'Reviewed' ? 'Reviewed' : 'Pending Management Review'}
              </span>
            </div>

            {/* Scrollable Content */}
            <div className="p-6 overflow-y-auto space-y-4 max-h-[58vh]">
              {modalReport.title && (
                <p className="text-sm font-bold text-gray-900">{modalReport.title}</p>
              )}

              <FormattedReportContent text={modalReport.reportText} />

              {/* Existing review if any */}
              {modalReport.reviewNote && (
                <div className="bg-blue-50/80 border border-blue-100 rounded-2xl p-4 text-xs text-blue-900 mt-4">
                  <span className="font-bold">Management Review ({modalReport.reviewedBy || 'Super Admin'}): </span>
                  {modalReport.reviewNote}
                </div>
              )}
            </div>

            {/* Modal Review Input Box if toggled */}
            {showModalReviewBox && (
              <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center gap-2 animate-in slide-in-from-bottom-2 duration-150">
                <input
                  type="text"
                  autoFocus
                  placeholder={`Write review & feedback for ${modalReport.name}...`}
                  value={replyInputs[modalReport.id] || ''}
                  onChange={(e) => setReplyInputs((prev) => ({ ...prev, [modalReport.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSendReview(modalReport.id, replyInputs[modalReport.id]);
                      setShowModalReviewBox(false);
                    }
                  }}
                  className="flex-grow px-4 py-2 border border-gray-200 rounded-full text-xs bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:border-blue-400"
                />
                <button
                  type="button"
                  disabled={sendingReviewId === modalReport.id}
                  onClick={async () => {
                    await handleSendReview(modalReport.id, replyInputs[modalReport.id]);
                    setShowModalReviewBox(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  <Send size={12} />
                  Send Feedback
                </button>
              </div>
            )}

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between bg-white">
              <button
                type="button"
                onClick={() => setShowModalReviewBox((prev) => !prev)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-medium transition cursor-pointer"
              >
                <MessageSquare size={14} className="text-gray-500" />
                Add Review &amp; Feedback
              </button>

              <button
                type="button"
                onClick={() => {
                  setModalReport(null);
                  setShowModalReviewBox(false);
                }}
                className="px-6 py-2 rounded-full bg-[#0F172A] hover:bg-black text-white text-xs font-semibold transition cursor-pointer shadow-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CrmWorkReportView;

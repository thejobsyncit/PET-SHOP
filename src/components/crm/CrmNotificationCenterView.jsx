import React, { useState, useMemo } from 'react';
import {
  Bell, CheckCircle2, RotateCcw, Trash2, Mail, MailOpen, Search,
  Filter, CheckCheck, Clock, Shield, Sparkles, ChevronRight,
  ExternalLink, Calendar, AlertCircle, ArrowLeft, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiRequest } from '../../services/api.js';

export default function CrmNotificationCenterView({
  crmToken,
  crmUser,
  notifications = [],
  setNotifications,
  loadNotifications,
  onNavigateSection
}) {
  // 3 Primary Categories: 'all' | 'unread' | 'read'
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [selectedNotificationId, setSelectedNotificationId] = useState(null);
  const [loadingAction, setLoadingAction] = useState(false);

  // Unread & Read counts
  const unreadCount = useMemo(() => notifications.filter(n => !n.is_read).length, [notifications]);
  const readCount = useMemo(() => notifications.filter(n => n.is_read).length, [notifications]);
  const totalCount = notifications.length;

  // Filtered list based on Tab, Search, and Type
  const filteredNotifications = useMemo(() => {
    return notifications.filter(n => {
      // 1. Categorization Tab Filter
      if (activeTab === 'unread' && n.is_read) return false;
      if (activeTab === 'read' && !n.is_read) return false;

      // 2. Type Filter
      if (typeFilter !== 'All') {
        const type = (n.notification_type || n.type || '').toLowerCase();
        const title = (n.title || '').toLowerCase();
        if (typeFilter === 'Tasks' && !type.includes('task') && !title.includes('task')) return false;
        if (typeFilter === 'Leaves' && !type.includes('leave') && !title.includes('leave')) return false;
        if (typeFilter === 'Shifts' && !type.includes('shift') && !title.includes('shift')) return false;
        if (typeFilter === 'System' && !type.includes('system') && !title.includes('system') && !title.includes('login') && !title.includes('security')) return false;
      }

      // 3. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const titleMatch = (n.title || '').toLowerCase().includes(q);
        const messageMatch = (n.message || '').toLowerCase().includes(q);
        const idMatch = (n.id || '').toLowerCase().includes(q);
        const recipientMatch = (n.recipient_employee_id || n.recipient_email || '').toLowerCase().includes(q);
        if (!titleMatch && !messageMatch && !idMatch && !recipientMatch) return false;
      }

      return true;
    });
  }, [notifications, activeTab, typeFilter, searchQuery]);

  // Currently selected notification for detail reading view
  const selectedNotification = useMemo(() => {
    if (!selectedNotificationId) return null;
    return notifications.find(n => n.id === selectedNotificationId) || null;
  }, [notifications, selectedNotificationId]);

  // Handler: Open notification & mark as Read
  const handleOpenNotification = async (notif) => {
    setSelectedNotificationId(notif.id);

    // If already read, nothing else needed
    if (notif.is_read) return;

    // Optimistically update local state
    setNotifications(prev =>
      prev.map(n => n.id === notif.id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n)
    );

    // Persist to server
    try {
      await apiRequest(`/crm/notifications/${notif.id}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${crmToken}` }
      });
    } catch (err) {
      console.warn('Failed to persist read status:', err?.message);
    }
  };

  // Handler: Mark as Unread (Toggle back)
  const handleMarkAsUnread = async (e, notifId) => {
    e?.stopPropagation();
    setNotifications(prev =>
      prev.map(n => n.id === notifId ? { ...n, is_read: false, read_at: null } : n)
    );
    try {
      await apiRequest(`/crm/notifications/${notifId}/unread`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${crmToken}` }
      });
      toast.success('Notification marked as unopened.');
    } catch (err) {
      toast.error('Failed to update notification.');
    }
  };

  // Handler: Mark All as Read
  const handleMarkAllRead = async () => {
    if (unreadCount === 0) {
      toast('All messages are already opened and read.', { icon: 'ℹ️' });
      return;
    }
    setLoadingAction(true);
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true, read_at: new Date().toISOString() })));
    try {
      await apiRequest('/crm/notifications/mark-all-read', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${crmToken}` }
      });
      toast.success(`Marked ${unreadCount} message(s) as read.`);
    } catch (err) {
      toast.error('Failed to mark all as read.');
    } finally {
      setLoadingAction(false);
    }
  };

  // Handler: Delete single notification
  const handleDeleteNotification = async (e, notifId) => {
    e?.stopPropagation();
    setNotifications(prev => prev.filter(n => n.id !== notifId));
    if (selectedNotificationId === notifId) {
      setSelectedNotificationId(null);
    }
    try {
      await apiRequest(`/crm/notifications/${notifId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${crmToken}` }
      });
      toast.success('Notification removed.');
    } catch (err) {
      toast.error('Failed to delete notification.');
    }
  };

  // Handler: Clear all read notifications
  const handleClearRead = async () => {
    if (readCount === 0) {
      toast('No read messages to clear.', { icon: 'ℹ️' });
      return;
    }
    if (!window.confirm(`Are you sure you want to clear ${readCount} read message(s)? This action cannot be undone.`)) {
      return;
    }
    setLoadingAction(true);
    setNotifications(prev => prev.filter(n => !n.is_read));
    if (selectedNotification && selectedNotification.is_read) {
      setSelectedNotificationId(null);
    }
    try {
      await apiRequest('/crm/notifications/clear-read', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${crmToken}` }
      });
      toast.success(`Cleared ${readCount} read message(s).`);
    } catch (err) {
      toast.error('Failed to clear read messages.');
    } finally {
      setLoadingAction(false);
    }
  };

  // Helper: Format notification timestamp
  const formatTime = (isoString) => {
    if (!isoString) return 'Recent';
    try {
      const date = new Date(isoString);
      const now = new Date();
      const diffMs = now - date;
      const diffMins = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays === 1) return 'Yesterday';
      if (diffDays < 7) return `${diffDays}d ago`;
      return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (_) {
      return isoString;
    }
  };

  // Helper: Get badge color for notification type
  const getTypeBadge = (notif) => {
    const text = (notif.notification_type || notif.title || '').toLowerCase();
    if (text.includes('leave')) {
      return { label: 'Leave', bg: 'bg-purple-50 text-purple-700 border-purple-200' };
    }
    if (text.includes('task')) {
      return { label: 'Task', bg: 'bg-amber-50 text-amber-700 border-amber-200' };
    }
    if (text.includes('shift')) {
      return { label: 'Shift', bg: 'bg-blue-50 text-blue-700 border-blue-200' };
    }
    if (text.includes('order') || text.includes('ecommerce')) {
      return { label: 'Order', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    if (text.includes('alert') || text.includes('warning') || text.includes('security')) {
      return { label: 'Security', bg: 'bg-rose-50 text-rose-700 border-rose-200' };
    }
    return { label: 'Notice', bg: 'bg-slate-100 text-slate-700 border-slate-200' };
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & KPI Stat Cards */}
      <div className="bg-gradient-to-r from-[#1D3B2E] via-[#143527] to-[#0F2E23] text-white p-6 rounded-2xl border border-white/10 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-[#7CA085] flex items-center gap-1.5">
              <Bell size={12} className="text-[#A2C7AC]" />
              COMMUNICATIONS & ALERTS CENTER
            </span>
          </div>
          <h2 className="text-2xl font-serif font-bold tracking-tight text-[#FAFBF9]">
            Notification Messages
          </h2>
          <p className="text-xs text-[#C2D3C6] mt-0.5">
            Real-time operational alerts, workflow task assignments, leave decisions, and system announcements.
          </p>
        </div>

        {/* Global Toolbar Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadNotifications}
            disabled={loadingAction}
            className="px-3.5 py-2 bg-white/10 hover:bg-white/20 border border-white/15 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
            title="Refresh notifications"
          >
            <RefreshCw size={14} className={loadingAction ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={loadingAction || unreadCount === 0}
            className="px-3.5 py-2 bg-[#F3CE65] hover:bg-[#E5BF54] text-slate-900 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
            title="Mark all notifications as read"
          >
            <CheckCheck size={14} />
            Mark All Read
          </button>
          {readCount > 0 && (
            <button
              type="button"
              onClick={handleClearRead}
              disabled={loadingAction}
              className="px-3 py-2 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-rose-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
              title="Delete all read notifications"
            >
              <Trash2 size={14} />
              Clear Read
            </button>
          )}
        </div>
      </div>

      {/* KPI Overview Summary (3 Metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Metric 1: Total Messages */}
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`p-4 rounded-xl border text-left transition-all duration-200 cursor-pointer ${
            activeTab === 'all'
              ? 'bg-emerald-50/70 border-[#1c4b3a] shadow-xs'
              : 'bg-white border-[#E3EBE5] hover:border-[#1c4b3a]/40 shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">All Messages</span>
            <div className="w-8 h-8 rounded-lg bg-[#0F2E23]/10 text-primary flex items-center justify-center">
              <Mail size={16} />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-serif font-black text-primary">{totalCount}</span>
            <span className="text-xs text-gray-500 font-medium">total received</span>
          </div>
        </button>

        {/* Metric 2: Unopened / Unread Messages */}
        <button
          type="button"
          onClick={() => setActiveTab('unread')}
          className={`p-4 rounded-xl border text-left transition-all duration-200 cursor-pointer ${
            activeTab === 'unread'
              ? 'bg-rose-50/70 border-rose-500 shadow-xs'
              : 'bg-white border-[#E3EBE5] hover:border-rose-300 shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-rose-600 uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              Unopened Messages
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
              <Bell size={16} />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-serif font-black text-rose-600">{unreadCount}</span>
            <span className="text-xs text-rose-700/80 font-medium">pending attention</span>
          </div>
        </button>

        {/* Metric 3: Opened & Read Messages */}
        <button
          type="button"
          onClick={() => setActiveTab('read')}
          className={`p-4 rounded-xl border text-left transition-all duration-200 cursor-pointer ${
            activeTab === 'read'
              ? 'bg-blue-50/70 border-blue-500 shadow-xs'
              : 'bg-white border-[#E3EBE5] hover:border-blue-300 shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Opened & Read</span>
            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
              <MailOpen size={16} />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-serif font-black text-blue-700">{readCount}</span>
            <span className="text-xs text-blue-600/80 font-medium">archived & reviewed</span>
          </div>
        </button>
      </div>

      {/* Main Notification Console Box */}
      <div className="bg-white rounded-2xl border border-[#E3EBE5] shadow-xs overflow-hidden">
        {/* Navigation Tabs (Categorize into Three) & Search Filter Header */}
        <div className="p-4 sm:p-5 border-b border-[#E3EBE5] bg-[#FAFBF9]/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* THE THREE CORE CATEGORIES TABS */}
          <div className="flex items-center gap-1.5 bg-[#F1F6F2] p-1.5 rounded-xl border border-[#E3EBE5] shrink-0">
            {/* Category 1: All Messages */}
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 flex items-center gap-2 cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-white text-primary shadow-xs border border-[#E3EBE5]'
                  : 'text-gray-600 hover:text-primary hover:bg-white/50'
              }`}
            >
              <Mail size={14} />
              <span>All Messages</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                activeTab === 'all' ? 'bg-[#0F2E23] text-white' : 'bg-gray-200 text-gray-700'
              }`}>
                {totalCount}
              </span>
            </button>

            {/* Category 2: Unopened / Unread Messages */}
            <button
              type="button"
              onClick={() => setActiveTab('unread')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 flex items-center gap-2 cursor-pointer ${
                activeTab === 'unread'
                  ? 'bg-white text-rose-700 shadow-xs border border-rose-200'
                  : 'text-gray-600 hover:text-rose-700 hover:bg-white/50'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span>Unopened</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                activeTab === 'unread' ? 'bg-rose-600 text-white' : 'bg-rose-100 text-rose-700'
              }`}>
                {unreadCount}
              </span>
            </button>

            {/* Category 3: Opened & Read Messages */}
            <button
              type="button"
              onClick={() => setActiveTab('read')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all duration-200 flex items-center gap-2 cursor-pointer ${
                activeTab === 'read'
                  ? 'bg-white text-primary shadow-xs border border-[#E3EBE5]'
                  : 'text-gray-600 hover:text-primary hover:bg-white/50'
              }`}
            >
              <CheckCheck size={14} className="text-emerald-600" />
              <span>Opened & Read</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                activeTab === 'read' ? 'bg-emerald-700 text-white' : 'bg-gray-200 text-gray-700'
              }`}>
                {readCount}
              </span>
            </button>
          </div>

          {/* Search Input & Type Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-grow max-w-xl justify-end">
            {/* Search Input */}
            <div className="relative flex-grow">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search messages by title, content, or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-[#E3EBE5] rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#1c4b3a]/20 focus:border-[#1c4b3a] text-slate-800 placeholder-gray-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Type Filter Select */}
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-[#E3EBE5] rounded-xl text-slate-700 font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#1c4b3a]/20 cursor-pointer shrink-0"
            >
              <option value="All">All Types</option>
              <option value="Tasks">Tasks</option>
              <option value="Leaves">Leaves</option>
              <option value="Shifts">Shifts</option>
              <option value="System">System & Security</option>
            </select>
          </div>
        </div>

        {/* Master-Detail Split Reading Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
          {/* LEFT COLUMN: List of Notifications (5 cols on large screens) */}
          <div className={`lg:col-span-5 border-r border-[#E3EBE5] flex flex-col ${
            selectedNotification ? 'hidden lg:flex' : 'flex'
          }`}>
            {/* List Status Summary Bar */}
            <div className="px-4 py-2.5 bg-[#FAFBF9] border-b border-[#E3EBE5] flex items-center justify-between text-[11px] font-bold text-gray-500">
              <span>
                Showing {filteredNotifications.length} of {notifications.length} message(s)
              </span>
              <span className="text-[#1c4b3a] font-medium">
                {activeTab === 'unread' ? 'Unopened Only' : activeTab === 'read' ? 'Opened & Read Only' : 'All Messages'}
              </span>
            </div>

            {/* Notification Items Scrollable List */}
            <div className="overflow-y-auto max-h-[640px] divide-y divide-[#E3EBE5]">
              {filteredNotifications.length === 0 ? (
                <div className="py-16 px-6 text-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-[#F1F6F2] text-gray-400 flex items-center justify-center mx-auto">
                    {activeTab === 'unread' ? <CheckCircle2 size={24} className="text-emerald-500" /> : <Mail size={24} />}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-primary font-serif">
                      {activeTab === 'unread'
                        ? 'You are all caught up!'
                        : activeTab === 'read'
                        ? 'No read messages found'
                        : 'No notifications found'}
                    </h4>
                    <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
                      {searchQuery
                        ? `No messages matched "${searchQuery}". Try a different keyword.`
                        : activeTab === 'unread'
                        ? 'There are no unopened notification messages requiring your attention right now.'
                        : 'Any notification you click and open will automatically appear in this section.'}
                    </p>
                  </div>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-xs text-primary font-bold hover:underline"
                    >
                      Clear search filter
                    </button>
                  )}
                </div>
              ) : (
                filteredNotifications.map((n) => {
                  const isSelected = selectedNotificationId === n.id;
                  const badge = getTypeBadge(n);
                  return (
                    <div
                      key={n.id}
                      onClick={() => handleOpenNotification(n)}
                      className={`p-4 transition-all duration-150 cursor-pointer relative group ${
                        isSelected
                          ? 'bg-[#EBF3EE] border-l-4 border-[#1c4b3a]'
                          : !n.is_read
                          ? 'bg-[#F9FCFA] hover:bg-[#F1F6F2] border-l-4 border-rose-500'
                          : 'bg-white hover:bg-slate-50/80 border-l-4 border-transparent'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {/* Unread / Read Indicator Dot */}
                          {!n.is_read ? (
                            <span
                              className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 ring-2 ring-rose-200"
                              title="Unopened message"
                            />
                          ) : (
                            <span
                              className="w-2.5 h-2.5 rounded-full bg-gray-300 shrink-0"
                              title="Opened message"
                            />
                          )}

                          {/* Category Badge */}
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${badge.bg}`}>
                            {badge.label}
                          </span>

                          {/* Recipient tag if present */}
                          {n.recipient_employee_id && (
                            <span className="text-[10px] text-gray-400 font-mono hidden sm:inline">
                              #{n.recipient_employee_id.replace('crm_usr_', '')}
                            </span>
                          )}
                        </div>

                        {/* Timestamp */}
                        <span className="text-[10px] text-gray-400 font-medium shrink-0 flex items-center gap-1">
                          <Clock size={10} />
                          {formatTime(n.created_at)}
                        </span>
                      </div>

                      {/* Notification Title */}
                      <h4 className={`text-xs mt-1.5 line-clamp-1 ${
                        !n.is_read ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
                      }`}>
                        {n.title}
                      </h4>

                      {/* Message Preview */}
                      <p className="text-[11px] text-gray-500 line-clamp-2 mt-1 leading-relaxed">
                        {n.message}
                      </p>

                      {/* Row Hover Quick Actions */}
                      <div className="mt-2.5 flex items-center justify-between pt-1 border-t border-gray-100/80">
                        <span className={`text-[10px] font-bold ${
                          !n.is_read ? 'text-rose-600' : 'text-gray-400'
                        }`}>
                          {!n.is_read ? '● Unopened — Click to Read' : '✓ Opened & Read'}
                        </span>

                        <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          {n.is_read ? (
                            <button
                              type="button"
                              onClick={(e) => handleMarkAsUnread(e, n.id)}
                              className="p-1 text-gray-400 hover:text-slate-800 rounded hover:bg-gray-100"
                              title="Mark as unopened"
                            >
                              <RotateCcw size={12} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenNotification(n);
                              }}
                              className="p-1 text-emerald-600 hover:text-emerald-800 rounded hover:bg-emerald-50"
                              title="Mark as opened"
                            >
                              <CheckCheck size={12} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => handleDeleteNotification(e, n.id)}
                            className="p-1 text-rose-400 hover:text-rose-600 rounded hover:bg-rose-50"
                            title="Delete notification"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Full Reading Pane & Message Details (7 cols on large screens) */}
          <div className={`lg:col-span-7 flex flex-col ${
            !selectedNotification ? 'hidden lg:flex' : 'flex'
          }`}>
            {selectedNotification ? (
              <div className="p-6 md:p-8 flex flex-col h-full bg-white">
                {/* Mobile Back Button */}
                <div className="lg:hidden mb-4">
                  <button
                    type="button"
                    onClick={() => setSelectedNotificationId(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline cursor-pointer"
                  >
                    <ArrowLeft size={14} /> Back to messages list
                  </button>
                </div>

                {/* Message Header */}
                <div className="border-b border-[#E3EBE5] pb-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-md border ${getTypeBadge(selectedNotification).bg}`}>
                        {getTypeBadge(selectedNotification).label}
                      </span>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-md ${
                        selectedNotification.is_read
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {selectedNotification.is_read ? '✓ Opened & Read' : '● Unopened Message'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Mark as Unread Toggle */}
                      {selectedNotification.is_read ? (
                        <button
                          type="button"
                          onClick={(e) => handleMarkAsUnread(e, selectedNotification.id)}
                          className="px-3 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-50 transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        >
                          <RotateCcw size={12} />
                          Mark as Unread
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenNotification(selectedNotification)}
                          className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        >
                          <CheckCheck size={12} />
                          Mark as Read
                        </button>
                      )}

                      {/* Delete Button */}
                      <button
                        type="button"
                        onClick={(e) => handleDeleteNotification(e, selectedNotification.id)}
                        className="px-3 py-1.5 border border-rose-200 text-rose-600 rounded-lg text-xs font-bold hover:bg-rose-50 transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        title="Delete this notification"
                      >
                        <Trash2 size={12} />
                        Delete
                      </button>
                    </div>
                  </div>

                  {/* Notification Subject / Title */}
                  <h3 className="text-xl md:text-2xl font-serif font-bold text-primary leading-tight">
                    {selectedNotification.title}
                  </h3>

                  {/* Metadata Row */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-gray-500 mt-3 pt-3 border-t border-gray-100">
                    <div className="flex items-center gap-1.5">
                      <Clock size={13} className="text-gray-400" />
                      <span>
                        Received: <strong>{new Date(selectedNotification.created_at).toLocaleString('en-IN', {
                          weekday: 'short',
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}</strong>
                      </span>
                    </div>

                    {selectedNotification.read_at && (
                      <div className="flex items-center gap-1.5 text-emerald-700">
                        <CheckCheck size={13} />
                        <span>
                          Read on: <strong>{new Date(selectedNotification.read_at).toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}</strong>
                        </span>
                      </div>
                    )}

                    {selectedNotification.id && (
                      <span className="font-mono text-[10px] text-gray-400">
                        ID: {selectedNotification.id}
                      </span>
                    )}
                  </div>
                </div>

                {/* Message Body Content */}
                <div className="flex-grow py-6 overflow-y-auto">
                  <div className="bg-[#FAFBF9] border border-[#E3EBE5] rounded-xl p-5 md:p-6 text-slate-800 text-sm leading-relaxed whitespace-pre-wrap">
                    {selectedNotification.message}
                  </div>

                  {/* Contextual Action Deep-Links */}
                  {(() => {
                    const title = (selectedNotification.title || '').toLowerCase();
                    const text = (selectedNotification.message || '').toLowerCase();
                    if (title.includes('leave') || text.includes('leave')) {
                      return (
                        <div className="mt-5 p-4 bg-purple-50/60 border border-purple-200 rounded-xl flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <Calendar size={18} className="text-purple-600" />
                            <div>
                              <div className="text-xs font-bold text-purple-900">Leave Management Hub</div>
                              <div className="text-[11px] text-purple-700">Review, approve, or track your leave requests.</div>
                            </div>
                          </div>
                          {onNavigateSection && (
                            <button
                              type="button"
                              onClick={() => onNavigateSection('leaves')}
                              className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                            >
                              Go to Leaves <ChevronRight size={13} />
                            </button>
                          )}
                        </div>
                      );
                    }
                    if (title.includes('task') || text.includes('task')) {
                      return (
                        <div className="mt-5 p-4 bg-amber-50/60 border border-amber-200 rounded-xl flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <CheckCircle2 size={18} className="text-amber-600" />
                            <div>
                              <div className="text-xs font-bold text-amber-900">Tasks Queue & Workflow</div>
                              <div className="text-[11px] text-amber-700">Open assigned tasks or update execution progress.</div>
                            </div>
                          </div>
                          {onNavigateSection && (
                            <button
                              type="button"
                              onClick={() => onNavigateSection('tasks')}
                              className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                            >
                              Go to Tasks <ChevronRight size={13} />
                            </button>
                          )}
                        </div>
                      );
                    }
                    if (title.includes('work report') || text.includes('dwr') || text.includes('report')) {
                      return (
                        <div className="mt-5 p-4 bg-blue-50/60 border border-blue-200 rounded-xl flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <Clock size={18} className="text-blue-600" />
                            <div>
                              <div className="text-xs font-bold text-blue-900">Daily Work Report Console</div>
                              <div className="text-[11px] text-blue-700">Submit end-of-shift milestone reports.</div>
                            </div>
                          </div>
                          {onNavigateSection && (
                            <button
                              type="button"
                              onClick={() => onNavigateSection('work_reports')}
                              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                            >
                              Go to Reports <ChevronRight size={13} />
                            </button>
                          )}
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>

                {/* Footer Bar */}
                <div className="pt-4 border-t border-[#E3EBE5] flex items-center justify-between text-xs text-gray-500">
                  <span className="flex items-center gap-1 text-gray-400">
                    <Shield size={12} /> Josh Pets Hub Secure CRM Notification
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedNotificationId(null)}
                    className="text-primary hover:underline font-bold cursor-pointer"
                  >
                    Close reading pane
                  </button>
                </div>
              </div>
            ) : (
              /* Placeholder when no notification is selected */
              <div className="p-12 flex flex-col items-center justify-center h-full text-center space-y-4 bg-[#FAFBF9]/50">
                <div className="w-16 h-16 rounded-2xl bg-white border border-[#E3EBE5] text-[#1c4b3a] shadow-xs flex items-center justify-center">
                  <MailOpen size={28} />
                </div>
                <div>
                  <h4 className="text-base font-serif font-bold text-primary">
                    Select a notification message to open and read
                  </h4>
                  <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 leading-relaxed">
                    Choose any message from the left list. Clicking on an unopened notification will automatically mark it as <strong>Opened & Read</strong>.
                  </p>
                </div>

                {filteredNotifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleOpenNotification(filteredNotifications[0])}
                    className="px-4 py-2 bg-[#0F2E23] hover:bg-[#1a4a39] text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs"
                  >
                    Open First Message ➔
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

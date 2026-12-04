import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Package, RefreshCw, CreditCard, Trash2, Sparkles, ArrowRight } from 'lucide-react';
import { apiRequest } from '../services/api.js';
import toast from 'react-hot-toast';

const Notifications = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('all');

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/notifications');
      if (data?.success && Array.isArray(data.notifications)) {
        setNotifications(data.notifications);
      }
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const filtered = useMemo(() => {
    if (activeFilter === 'unread') return notifications.filter((n) => !n.read);
    if (activeFilter === 'order') return notifications.filter((n) => n.type === 'order');
    if (activeFilter === 'restock') return notifications.filter((n) => n.type === 'restock');
    if (activeFilter === 'subscription') return notifications.filter((n) => n.type === 'subscription');
    return notifications;
  }, [notifications, activeFilter]);

  const handleMarkRead = async (id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    try {
      await apiRequest(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PUT' });
      window.dispatchEvent(new CustomEvent('notifications-updated'));
    } catch (_) {}
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await apiRequest('/notifications/mark-all-read', { method: 'PUT' });
      window.dispatchEvent(new CustomEvent('notifications-updated'));
      toast.success('All notifications marked as read');
    } catch (_) {}
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    try {
      await apiRequest(`/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' });
      window.dispatchEvent(new CustomEvent('notifications-updated'));
    } catch (_) {}
  };

  const getTypeIcon = (type) => {
    if (type === 'order') return <Package size={18} className="text-emerald-700" />;
    if (type === 'restock') return <RefreshCw size={18} className="text-amber-700" />;
    if (type === 'subscription') return <CreditCard size={18} className="text-blue-700" />;
    return <Sparkles size={18} className="text-primary" />;
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white border border-beige rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-primary text-accent flex items-center justify-center shrink-0">
              <Bell size={22} />
            </div>
            <div>
              <h1 className="font-serif text-xl sm:text-2xl font-bold text-primary">Notifications</h1>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                Order confirmations, shipping updates, restock alerts & subscription updates
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            {unreadCount > 0 && (
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                {unreadCount} unread
              </span>
            )}
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0}
              className="px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 hover:bg-primary-light disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <CheckCheck size={14} /> Mark all read
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'All' },
            { id: 'unread', label: `Unread (${unreadCount})` },
            { id: 'order', label: 'Orders & Delivery' },
            { id: 'restock', label: 'Restock Alerts' },
            { id: 'subscription', label: 'Subscriptions' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeFilter === tab.id
                  ? 'bg-primary text-white shadow-xs'
                  : 'bg-white text-gray-600 border border-beige hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Notification List */}
        {loading ? (
          <div className="bg-white border border-beige rounded-2xl p-12 text-center text-sm text-gray-500">
            Loading notifications...
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-beige rounded-2xl p-12 text-center space-y-3">
            <Bell size={36} className="mx-auto text-gray-300" />
            <h3 className="font-serif text-lg font-bold text-primary">No notifications here</h3>
            <p className="text-xs text-gray-500 max-w-md mx-auto">
              You'll receive notifications here for order confirmations, shipping updates, product restock alerts, and subscription renewals.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((notif) => (
              <div
                key={notif.id}
                onClick={() => {
                  if (!notif.read) handleMarkRead(notif.id);
                  if (notif.link) navigate(notif.link);
                }}
                className={`p-4 sm:p-5 rounded-2xl border transition flex items-start justify-between gap-4 cursor-pointer ${
                  notif.read
                    ? 'bg-white border-beige hover:border-gray-300'
                    : 'bg-amber-50/60 border-amber-200 hover:border-amber-300 shadow-2xs'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    notif.read ? 'bg-gray-100' : 'bg-white border border-amber-200'
                  }`}>
                    {getTypeIcon(notif.type)}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-bold text-sm text-primary">{notif.title}</h4>
                      {!notif.read && (
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-gray-600 leading-relaxed">{notif.message}</p>
                    <p className="text-[11px] text-gray-400">
                      {notif.createdAt ? new Date(notif.createdAt).toLocaleString('en-IN') : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {notif.link && (
                    <ArrowRight size={15} className="text-gray-400" />
                  )}
                  <button
                    type="button"
                    onClick={(e) => handleDelete(notif.id, e)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    title="Delete notification"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Notifications;

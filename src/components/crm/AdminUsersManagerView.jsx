import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, Trash, Search, RefreshCw, Shield,
  Mail, Phone, MapPin, Calendar, Crown, Sparkles, Clock
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiRequest } from '../../services/api.js';

const getSubscriptionBadge = (u) => {
  if (u.subscriptionInfo) return u.subscriptionInfo;
  const sub = u.subscription || u.membership || null;
  if (!sub || (!sub.planName && !sub.planId && !sub.status)) {
    return { hasPlan: false, status: 'NONE', planName: 'No Plan', daysLeft: 0, expiryDate: null };
  }
  const expiryIso = sub.expiryDate || sub.endDate || sub.expiresAt || null;
  let daysLeft = 0;
  let isExpired = false;
  if (expiryIso) {
    const diffMs = new Date(expiryIso).getTime() - Date.now();
    daysLeft = Math.max(0, Math.ceil(diffMs / 86400000));
    isExpired = diffMs <= 0;
  }
  return {
    hasPlan: true,
    status: isExpired ? 'EXPIRED' : String(sub.status || 'ACTIVE').toUpperCase(),
    planName: sub.planName || sub.planId || 'Active Plan',
    daysLeft,
    expiryDate: expiryIso,
  };
};

const formatDate = (dateStr) => {
  if (!dateStr) return 'N/A';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const AdminUsersManagerView = ({ crmToken }) => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [planFilter, setPlanFilter] = useState('ALL');

  const getHeaders = () => {
    const tok = crmToken || localStorage.getItem('joshpetshub_token') || localStorage.getItem('joshpetshub_crm_token');
    return tok ? { headers: { Authorization: `Bearer ${tok}` } } : {};
  };

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/admin/users', getHeaders());
      if (res?.success) {
        const baseUsers = Array.isArray(res.users) ? res.users : [];
        const providers = Array.isArray(res.serviceProviders) ? res.serviceProviders : [];
        const byKey = new Map();

        baseUsers.forEach((u) => {
          const key = (u.email || u.id || u._id || '').toLowerCase();
          byKey.set(key, { ...u, subscriptionInfo: getSubscriptionBadge(u) });
        });

        providers.forEach((p) => {
          const key = (p.email || p.id || p._id || '').toLowerCase();
          const existing = byKey.get(key);
          const merged = existing
            ? {
                ...existing,
                ...p,
                role: p.role || existing.role || 'SERVICE_PROVIDER',
                serviceCategory: p.serviceCategory || p.service_category || existing.serviceCategory,
                registeredOn: existing.registeredOn || p.registeredOn || p.createdAt || p.created_at || p.completedAt,
                subscriptionInfo: getSubscriptionBadge(p.subscription ? p : existing),
              }
            : {
                ...p,
                role: p.role || 'SERVICE_PROVIDER',
                subscriptionInfo: getSubscriptionBadge(p),
              };
          byKey.set(key, merged);
        });

        const combined = Array.from(byKey.values()).sort((a, b) => {
          const da = new Date(a.registeredOn || a.createdAt || a.created_at || 0).getTime();
          const db = new Date(b.registeredOn || b.createdAt || b.created_at || 0).getTime();
          return db - da;
        });

        setUsers(combined);
      }
    } catch (err) {
      console.warn('Failed to load registered users:', err);
      toast.error('Failed to load registered accounts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [crmToken]);

  const handleDeleteUser = async (userId) => {
    if (!window.confirm('Are you sure you want to delete this registered user?')) return;
    try {
      const res = await apiRequest(`/admin/users/${userId}`, {
        ...getHeaders(),
        method: 'DELETE',
      });
      if (res?.success) {
        toast.success('User account deleted.');
        setUsers((prev) => prev.filter((u) => (u._id || u.id) !== userId));
      } else {
        toast.error(res?.message || 'Failed to delete user.');
      }
    } catch (err) {
      toast.error(err.message || 'Error deleting user.');
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (u.name || '').toLowerCase().includes(q) ||
        (u.businessName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phone || u.mobile || '').toLowerCase().includes(q) ||
        (u.purpose || '').toLowerCase().includes(q) ||
        (u.serviceCategory || '').toLowerCase().includes(q) ||
        (u.location || u.city || '').toLowerCase().includes(q);

      const roleUpper = (u.role || 'CUSTOMER').toUpperCase();
      const matchesRole =
        roleFilter === 'ALL' ||
        (roleFilter === 'ADMIN'
          ? roleUpper === 'ADMIN' || roleUpper === 'SUPERADMIN'
          : roleUpper === roleFilter.toUpperCase());

      const subStatus = u.subscriptionInfo?.status || 'NONE';
      const matchesPlan =
        planFilter === 'ALL' ||
        (planFilter === 'ACTIVE' && subStatus === 'ACTIVE') ||
        (planFilter === 'EXPIRED' && subStatus === 'EXPIRED') ||
        (planFilter === 'NONE' && subStatus === 'NONE');

      return matchesSearch && matchesRole && matchesPlan;
    });
  }, [users, search, roleFilter, planFilter]);

  const activeSubsCount = useMemo(
    () => users.filter((u) => u.subscriptionInfo?.status === 'ACTIVE').length,
    [users]
  );

  return (
    <div className="space-y-6">
      {/* Top Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
            Total Registered Accounts
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-serif font-black text-slate-900">{users.length}</span>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">All Roles</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
            Pet Parents / Customers
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-serif font-black text-indigo-600">
              {users.filter((u) => (u.role || 'CUSTOMER') === 'CUSTOMER').length}
            </span>
            <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">Clients</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
            Service Providers
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-serif font-black text-purple-700">
              {users.filter((u) => u.role === 'SERVICE_PROVIDER').length}
            </span>
            <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full">Partners</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
            Active Subscriptions
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-serif font-black text-[#0F2E23]">{activeSubsCount}</span>
            <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full">Subscribed</span>
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Registered Accounts Manager</h3>
            <p className="text-xs text-slate-500">
              View user intent ("I&apos;m here for"), provider service categories, registration dates, and active subscription plans.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, phone, category..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F2E23]"
              />
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-semibold text-slate-700 cursor-pointer focus:outline-none"
            >
              <option value="ALL">All Roles</option>
              <option value="CUSTOMER">Customers Only</option>
              <option value="SERVICE_PROVIDER">Service Providers</option>
              <option value="ADMIN">Admins Only</option>
            </select>

            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-semibold text-slate-700 cursor-pointer focus:outline-none"
            >
              <option value="ALL">All Plans</option>
              <option value="ACTIVE">Active Plan</option>
              <option value="EXPIRED">Expired Plan</option>
              <option value="NONE">No Plan</option>
            </select>

            <button
              type="button"
              onClick={loadUsers}
              className="p-1.5 text-slate-500 hover:text-[#0F2E23] hover:bg-slate-100 rounded-lg transition cursor-pointer"
              title="Refresh Users"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw size={14} className="animate-spin" /> Loading registered users...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">User Name &amp; Contact</th>
                  <th className="py-3 px-4">I&apos;m Here For / Service Category</th>
                  <th className="py-3 px-4">Registered On</th>
                  <th className="py-3 px-4">Subscription Plan</th>
                  <th className="py-3 px-4">Current Role</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredUsers.map((u) => {
                  const uId = u._id || u.id;
                  const roleUpper = (u.role || 'CUSTOMER').toUpperCase();
                  const sub = u.subscriptionInfo || getSubscriptionBadge(u);
                  const regDate = u.registeredOn || u.createdAt || u.created_at;

                  return (
                    <tr key={uId} className="hover:bg-slate-50/70 transition">
                      {/* Name with Email & Phone under Name (No round avatar circle) */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5">
                          <div className="font-bold text-slate-900 text-[13px]">{u.name || 'Unnamed'}</div>
                          <div className="text-[11px] font-mono text-slate-600 flex items-center gap-1">
                            <Mail size={10} className="text-slate-400 shrink-0" />
                            <span>{u.email}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1">
                            <Phone size={10} className="text-slate-400 shrink-0" />
                            <span>{u.phone || u.mobile || 'N/A'}</span>
                          </div>
                        </div>
                      </td>

                      {/* I'm Here For (Customer) / Provided Service Category (Service Provider) + Location */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          {roleUpper === 'SERVICE_PROVIDER' ? (
                            u.serviceCategory ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 text-[10.5px] font-bold">
                                <Sparkles size={10} />
                                {u.serviceCategory}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">Category not set</span>
                            )
                          ) : u.purpose ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 text-[10.5px] font-bold">
                              Here for: {u.purpose}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">-</span>
                          )}
                          <div className="text-[11px] text-slate-500 flex items-center gap-1">
                            <MapPin size={10} className="text-slate-400 shrink-0" />
                            <span>{u.location || u.city || 'India'}</span>
                          </div>
                        </div>
                      </td>

                      {/* Registered On Date */}
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                          <Calendar size={11} className="text-slate-400" />
                          <span>{formatDate(regDate)}</span>
                        </div>
                      </td>

                      {/* Subscription Plan & Days Left */}
                      <td className="py-3.5 px-4">
                        {sub.hasPlan ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  sub.status === 'ACTIVE'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}
                              >
                                <Crown size={10} />
                                {sub.planName}
                              </span>
                            </div>
                            <div className="text-[10.5px] font-semibold flex items-center gap-1 text-slate-600">
                              <Clock size={10} className="text-slate-400" />
                              {sub.status === 'ACTIVE' ? (
                                <span className="text-emerald-700">
                                  {sub.daysLeft} day{sub.daysLeft === 1 ? '' : 's'} left
                                  {sub.expiryDate ? ` • Exp ${formatDate(sub.expiryDate)}` : ''}
                                </span>
                              ) : (
                                <span className="text-rose-600">Expired</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-semibold">
                            No Plan
                          </span>
                        )}
                      </td>

                      {/* Current Role */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`font-bold px-2.5 py-0.5 rounded-full text-[9.5px] uppercase ${
                            roleUpper === 'ADMIN' || roleUpper === 'SUPERADMIN'
                              ? 'bg-rose-100 text-rose-700'
                              : roleUpper === 'SERVICE_PROVIDER'
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {roleUpper === 'SERVICE_PROVIDER' ? 'SERVICE PROVIDER' : roleUpper}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(uId)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="Delete Account"
                        >
                          <Trash size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan="6" className="p-8 text-center text-slate-400 italic">
                      No registered users matched the filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminUsersManagerView;

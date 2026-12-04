import React, { useState, useEffect } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid
} from 'recharts';
import { Users, Briefcase, RefreshCw, TrendingUp, Award, Sparkles, Calendar, Filter, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiRequest } from '../../services/api.js';

const INTENT_COLORS = ['#0F2E23', '#1D4ED8', '#059669', '#D97706', '#7C3AED', '#EC4899', '#64748B'];
const CATEGORY_COLORS = ['#1D3B2E', '#0284C7', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#0D9488', '#6366F1'];

const formatMonthLabel = (ym) => {
  if (!ym || ym === 'Unknown' || !/^\d{4}-\d{2}$/.test(ym)) return ym || 'Unknown';
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
};

const MarketingRegistrationStatsView = ({ crmToken }) => {
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [availableMonths, setAvailableMonths] = useState([]);
  const [userTimelineMode, setUserTimelineMode] = useState('month'); // 'month' | 'date'
  const [providerTimelineMode, setProviderTimelineMode] = useState('month'); // 'month' | 'date'

  const [stats, setStats] = useState({
    userIntents: { totalCustomers: 0, specifiedCount: 0, notSpecifiedCount: 0, topIntent: null, items: [], timeline: { byMonth: [], byDate: [] } },
    providerCategories: { totalProviders: 0, specifiedCount: 0, topCategory: null, items: [], timeline: { byMonth: [], byDate: [] } }
  });

  const loadStats = async (monthVal = selectedMonth, dateVal = selectedDate) => {
    setLoading(true);
    try {
      const headers = crmToken ? { Authorization: `Bearer ${crmToken}` } : {};
      const params = new URLSearchParams();
      if (dateVal) {
        params.set('date', dateVal);
      } else if (monthVal && monthVal !== 'all') {
        params.set('month', monthVal);
      }
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiRequest(`/crm/marketing/registration-stats${qs}`, { headers });
      if (res?.success) {
        setAvailableMonths(Array.isArray(res.availableMonths) ? res.availableMonths : []);
        setStats({
          userIntents: res.userIntents || { totalCustomers: 0, specifiedCount: 0, notSpecifiedCount: 0, topIntent: null, items: [], timeline: { byMonth: [], byDate: [] } },
          providerCategories: res.providerCategories || { totalProviders: 0, specifiedCount: 0, topCategory: null, items: [], timeline: { byMonth: [], byDate: [] } }
        });
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to load registration statistics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats(selectedMonth, selectedDate);
  }, [crmToken, selectedMonth, selectedDate]);

  const { userIntents, providerCategories } = stats;
  const specifiedIntentItems = (userIntents.items || []).filter((i) => !i.label.startsWith('Not Specified'));

  const activeUserTimeline =
    userTimelineMode === 'date'
      ? (userIntents.timeline?.byDate || [])
      : (userIntents.timeline?.byMonth || []);

  const activeProviderTimeline =
    providerTimelineMode === 'date'
      ? (providerCategories.timeline?.byDate || [])
      : (providerCategories.timeline?.byMonth || []);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header + Month/Date Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#E3EBE5] p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 inline-flex items-center gap-1 mb-2">
            <Sparkles size={11} /> Marketing Insights
          </span>
          <h2 className="font-serif text-xl font-bold text-[#0F2E23]">
            Registration Intent & Service Category Statistics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Month-wise & date-wise breakdown of customer &ldquo;I&apos;m Here For&rdquo; selections and Service Provider categories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
            <Filter size={13} className="text-slate-400" />
            <select
              value={selectedMonth}
              onChange={(e) => {
                setSelectedDate('');
                setSelectedMonth(e.target.value);
              }}
              aria-label="Filter by month"
              className="bg-transparent font-bold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="all">All Months</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
            <Calendar size={13} className="text-slate-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              aria-label="Filter by specific date"
              className="bg-transparent font-bold text-slate-700 focus:outline-none cursor-pointer"
            />
          </div>

          {(selectedMonth !== 'all' || selectedDate) && (
            <button
              type="button"
              onClick={() => {
                setSelectedMonth('all');
                setSelectedDate('');
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 cursor-pointer"
            >
              <X size={13} /> Clear
            </button>
          )}

          <button
            type="button"
            onClick={() => loadStats(selectedMonth, selectedDate)}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2E23] hover:bg-[#194636] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#E3EBE5] p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Registered Customers</span>
            <Users size={15} className="text-[#0F2E23]" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{userIntents.totalCustomers}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {userIntents.specifiedCount} with &ldquo;I&apos;m Here For&rdquo; selected
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E3EBE5] p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Top &ldquo;I&apos;m Here For&rdquo;</span>
            <TrendingUp size={15} className="text-emerald-600" />
          </div>
          <div className="text-lg font-extrabold text-[#0F2E23] mt-1 truncate" title={userIntents.topIntent?.label}>
            {userIntents.topIntent?.count > 0 ? userIntents.topIntent.label : 'No selections yet'}
          </div>
          <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
            {userIntents.topIntent?.count > 0
              ? `${userIntents.topIntent.count} users (${userIntents.topIntent.percentage}%)`
              : 'New sign-ups appear here'}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E3EBE5] p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Registered Providers</span>
            <Briefcase size={15} className="text-sky-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{providerCategories.totalProviders}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">{providerCategories.specifiedCount} categorized</div>
        </div>

        <div className="bg-white rounded-xl border border-[#E3EBE5] p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Most Popular Category</span>
            <Award size={15} className="text-amber-500" />
          </div>
          <div className="text-lg font-extrabold text-[#0F2E23] mt-1 truncate" title={providerCategories.topCategory?.label}>
            {providerCategories.topCategory?.label || '—'}
          </div>
          <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
            {providerCategories.topCategory
              ? `${providerCategories.topCategory.count} providers (${providerCategories.topCategory.percentage}%)`
              : 'No data yet'}
          </div>
        </div>
      </div>

      {/* Two Separate Statistical Panels Side by Side */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Statistic 1: User Registration Intent ("I'm Here For") */}
        <div className="bg-white rounded-2xl border border-[#E3EBE5] shadow-xs overflow-hidden flex flex-col">
          <div className="px-6 py-4 bg-[#FAFBF9] border-b border-[#E3EBE5] flex items-center justify-between">
            <div>
              <h3 className="font-serif text-base font-bold text-[#0F2E23] flex items-center gap-2">
                <Users size={16} className="text-emerald-700" />
                User Intent: &ldquo;I&apos;m Here For&rdquo;
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Selections from customer sign-up (Pet, Services, Guidance, Adoption, Mating, Other)
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
              {userIntents.specifiedCount} Selected
            </span>
          </div>

          <div className="p-6 space-y-6 flex-1">
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={specifiedIntentItems} margin={{ top: 8, right: 12, left: -16, bottom: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#475569' }} interval={0} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748B' }} />
                  <Tooltip
                    formatter={(val, _name, props) => [`${val} users (${props.payload.percentage}%)`, 'Count']}
                    contentStyle={{ fontSize: '12px', borderRadius: '10px', borderColor: '#E2E8F0' }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {specifiedIntentItems.map((entry, idx) => (
                      <Cell key={entry.label} fill={INTENT_COLORS[idx % INTENT_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5 border-t border-slate-100 pt-4">
              {specifiedIntentItems.map((item, idx) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: INTENT_COLORS[idx % INTENT_COLORS.length] }}
                      />
                      {item.label}
                    </span>
                    <span className="font-bold text-slate-700">
                      {item.count} <span className="text-slate-400 font-normal">({item.percentage}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${item.count > 0 ? Math.max(item.percentage, 3) : 0}%`,
                        backgroundColor: INTENT_COLORS[idx % INTENT_COLORS.length]
                      }}
                    />
                  </div>
                </div>
              ))}
              {userIntents.notSpecifiedCount > 0 && (
                <p className="text-[11px] text-slate-400 pt-1">
                  + {userIntents.notSpecifiedCount} legacy customer account(s) registered before &ldquo;I&apos;m here for&rdquo; tracking.
                </p>
              )}
            </div>

            {/* Month-wise & Date-wise Statistical Report (Users) */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  User Registrations ({userTimelineMode === 'month' ? 'Month-wise' : 'Date-wise'})
                </h4>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setUserTimelineMode('month')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                      userTimelineMode === 'month' ? 'bg-white text-[#0F2E23] shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    By Month
                  </button>
                  <button
                    type="button"
                    onClick={() => setUserTimelineMode('date')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                      userTimelineMode === 'date' ? 'bg-white text-[#0F2E23] shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    By Date
                  </button>
                </div>
              </div>

              <div className="max-h-48 overflow-y-auto border border-slate-100 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="py-2 px-3">{userTimelineMode === 'month' ? 'Month' : 'Date'}</th>
                      <th className="py-2 px-3 text-center">Registrations</th>
                      <th className="py-2 px-3">Top Intent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeUserTimeline.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-4 text-center text-slate-400">No records for selected period.</td>
                      </tr>
                    ) : (
                      activeUserTimeline.map((row) => (
                        <tr key={row.period || row.date} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-semibold text-slate-800">
                            {userTimelineMode === 'month' ? formatMonthLabel(row.period) : row.date}
                          </td>
                          <td className="py-2 px-3 text-center font-bold text-[#0F2E23]">{row.total}</td>
                          <td className="py-2 px-3 text-slate-600">{row.topLabel}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Statistic 2: Service Provider Category ("Service Category") */}
        <div className="bg-white rounded-2xl border border-[#E3EBE5] shadow-xs overflow-hidden flex flex-col">
          <div className="px-6 py-4 bg-[#FAFBF9] border-b border-[#E3EBE5] flex items-center justify-between">
            <div>
              <h3 className="font-serif text-base font-bold text-[#0F2E23] flex items-center gap-2">
                <Briefcase size={16} className="text-sky-700" />
                Service Provider Categories
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Which Service Category service providers registered under most
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold uppercase">
              {providerCategories.totalProviders} Providers
            </span>
          </div>

          <div className="p-6 space-y-6 flex-1">
            {providerCategories.items.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">No service provider data for selected period.</div>
            ) : (
              <>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={providerCategories.items} margin={{ top: 8, right: 12, left: -16, bottom: 28 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: '#475569' }}
                        interval={0}
                        angle={-20}
                        textAnchor="end"
                      />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748B' }} />
                      <Tooltip
                        formatter={(val, _name, props) => [`${val} providers (${props.payload.percentage}%)`, 'Count']}
                        contentStyle={{ fontSize: '12px', borderRadius: '10px', borderColor: '#E2E8F0' }}
                      />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                        {providerCategories.items.map((entry, idx) => (
                          <Cell key={entry.label} fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-2.5 border-t border-slate-100 pt-4">
                  {providerCategories.items.map((item, idx) => (
                    <div key={item.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                          />
                          {item.label}
                          {idx === 0 && item.label !== 'Not Specified' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold uppercase">
                              Top
                            </span>
                          )}
                        </span>
                        <span className="font-bold text-slate-700">
                          {item.count} <span className="text-slate-400 font-normal">({item.percentage}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.max(item.percentage, 2)}%`,
                            backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length]
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Month-wise & Date-wise Statistical Report (Service Providers) */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Provider Registrations ({providerTimelineMode === 'month' ? 'Month-wise' : 'Date-wise'})
                </h4>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setProviderTimelineMode('month')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                      providerTimelineMode === 'month' ? 'bg-white text-[#0F2E23] shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    By Month
                  </button>
                  <button
                    type="button"
                    onClick={() => setProviderTimelineMode('date')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                      providerTimelineMode === 'date' ? 'bg-white text-[#0F2E23] shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    By Date
                  </button>
                </div>
              </div>

              <div className="max-h-48 overflow-y-auto border border-slate-100 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="py-2 px-3">{providerTimelineMode === 'month' ? 'Month' : 'Date'}</th>
                      <th className="py-2 px-3 text-center">Registrations</th>
                      <th className="py-2 px-3">Top Category</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeProviderTimeline.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-4 text-center text-slate-400">No records for selected period.</td>
                      </tr>
                    ) : (
                      activeProviderTimeline.map((row) => (
                        <tr key={row.period || row.date} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-semibold text-slate-800">
                            {providerTimelineMode === 'month' ? formatMonthLabel(row.period) : row.date}
                          </td>
                          <td className="py-2 px-3 text-center font-bold text-sky-700">{row.total}</td>
                          <td className="py-2 px-3 text-slate-600">{row.topLabel}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MarketingRegistrationStatsView;

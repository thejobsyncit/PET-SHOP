import React, { useState, useEffect } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid
} from 'recharts';
import {
  IndianRupee, TrendingUp, Landmark, Clock3, CheckCircle2, RefreshCw,
  ChevronLeft, ChevronRight, Calendar, Sparkles
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiRequest } from '../../services/api.js';

const SUMMARY_COLORS = ['#0F2E23', '#059669', '#0284C7', '#D97706'];
const PROFIT_COLORS = ['#059669', '#6366F1', '#0F2E23', '#0284C7', '#F59E0B'];

const formatMonthLabel = (ym) => {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '';
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
};

const shiftMonth = (ym, delta) => {
  const [y, m] = (ym || new Date().toLocaleDateString('en-CA').slice(0, 7)).split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const shiftDate = (ymd, delta) => {
  const d = new Date(`${ymd || new Date().toLocaleDateString('en-CA')}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return d.toLocaleDateString('en-CA');
};

const FinanceAnalyticsView = ({ crmToken }) => {
  const todayStr = new Date().toLocaleDateString('en-CA');
  const currentMonthStr = todayStr.slice(0, 7);

  const [periodMode, setPeriodMode] = useState('all'); // 'all' | 'month' | 'day'
  const [selectedMonth, setSelectedMonth] = useState(currentMonthStr);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [timelineMode, setTimelineMode] = useState('month'); // 'month' | 'date'
  const [loading, setLoading] = useState(true);

  const [data, setData] = useState({
    paymentSummary: {
      totalFromProviders: 0,
      platformFeeEarned: 0,
      payoutApproved: 0,
      payoutPaid: 0,
      payoutPending: 0,
      refundedAmount: 0,
      successfulTransactions: 0
    },
    profitAndOutflow: {
      platformFeeProfit: 0,
      subscriptionRevenue: 0,
      totalRevenueProfit: 0,
      payoutPaid: 0,
      payoutPending: 0,
      totalPayoutOutflow: 0,
      barChartData: []
    },
    timeline: { byMonth: [], byDate: [] }
  });

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const headers = crmToken ? { Authorization: `Bearer ${crmToken}` } : {};
      const params = new URLSearchParams();
      if (periodMode === 'month' && selectedMonth) {
        params.set('month', selectedMonth);
      } else if (periodMode === 'day' && selectedDate) {
        params.set('date', selectedDate);
      } else {
        params.set('month', 'all');
      }
      const res = await apiRequest(`/crm/finance/analytics?${params.toString()}`, { headers });
      if (res?.success) {
        setData({
          paymentSummary: res.paymentSummary || data.paymentSummary,
          profitAndOutflow: res.profitAndOutflow || data.profitAndOutflow,
          timeline: res.timeline || { byMonth: [], byDate: [] }
        });
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to load finance analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [crmToken, periodMode, selectedMonth, selectedDate]);

  const { paymentSummary, profitAndOutflow, timeline } = data;

  const summaryChartData = [
    { name: 'From Providers', amount: paymentSummary.totalFromProviders || 0 },
    { name: 'Platform Fee', amount: paymentSummary.platformFeeEarned || 0 },
    { name: 'Payout Approved', amount: paymentSummary.payoutApproved || 0 },
    { name: 'Payout Pending', amount: paymentSummary.payoutPending || 0 }
  ];

  const profitBarData = profitAndOutflow.barChartData || [];
  const activeTimeline = timelineMode === 'date' ? (timeline.byDate || []) : (timeline.byMonth || []);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header & Day / Month Traversal Bar */}
      <div className="bg-white rounded-2xl border border-[#E3EBE5] p-6 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 inline-flex items-center gap-1 mb-2">
            <Sparkles size={11} /> Finance Intelligence
          </span>
          <h2 className="font-serif text-xl font-bold text-[#0F2E23]">
            Payment Flows, Platform Profit & Payout Statistics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Traverse by day or month to audit provider inflows, platform fees, subscription profit, and payouts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Mode Switcher */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            {[
              { id: 'all', label: 'All Time' },
              { id: 'month', label: 'By Month' },
              { id: 'day', label: 'By Day' }
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPeriodMode(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  periodMode === m.id ? 'bg-white text-[#0F2E23] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Month Traverser */}
          {periodMode === 'month' && (
            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-full px-2.5 py-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-600 cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft size={14} />
              </button>
              <div className="flex items-center gap-1.5 px-1">
                <Calendar size={13} className="text-[#0F2E23]" />
                <input
                  type="month"
                  value={selectedMonth}
                  max={currentMonthStr}
                  onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                />
              </div>
              <button
                type="button"
                disabled={selectedMonth >= currentMonthStr}
                onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-600 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                title="Next Month"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}

          {/* Day Traverser */}
          {periodMode === 'day' && (
            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-full px-2.5 py-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setSelectedDate((d) => shiftDate(d, -1))}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-600 cursor-pointer"
                title="Previous Day"
              >
                <ChevronLeft size={14} />
              </button>
              <div className="flex items-center gap-1.5 px-1">
                <Calendar size={13} className="text-[#0F2E23]" />
                <input
                  type="date"
                  value={selectedDate}
                  max={todayStr}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                />
              </div>
              <button
                type="button"
                disabled={selectedDate >= todayStr}
                onClick={() => setSelectedDate((d) => shiftDate(d, 1))}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-600 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                title="Next Day"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={loadAnalytics}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2E23] hover:bg-[#194636] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Two Separate Statistics on the Same Page */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* STATISTIC 1: Provider Inflows, Platform Fee & Payouts */}
        <div className="bg-white rounded-2xl border border-[#E3EBE5] shadow-xs overflow-hidden flex flex-col">
          <div className="px-6 py-4 bg-[#FAFBF9] border-b border-[#E3EBE5] flex items-center justify-between">
            <div>
              <h3 className="font-serif text-base font-bold text-[#0F2E23] flex items-center gap-2">
                <Landmark size={16} className="text-emerald-700" />
                1. Service Provider Inflows & Payout Breakdown
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Amount received from service providers, platform fees, approved & pending payouts
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
              {paymentSummary.successfulTransactions} Txns
            </span>
          </div>

          <div className="p-6 space-y-5 flex-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                  <IndianRupee size={11} /> From Service Providers
                </div>
                <div className="text-lg font-extrabold text-[#0F2E23] mt-1">
                  ₹{Number(paymentSummary.totalFromProviders || 0).toLocaleString('en-IN')}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                <div className="text-[10px] font-bold uppercase text-emerald-700 flex items-center gap-1">
                  <TrendingUp size={11} /> Platform Fee Collected
                </div>
                <div className="text-lg font-extrabold text-emerald-800 mt-1">
                  ₹{Number(paymentSummary.platformFeeEarned || 0).toLocaleString('en-IN')}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-100">
                <div className="text-[10px] font-bold uppercase text-sky-700 flex items-center gap-1">
                  <CheckCircle2 size={11} /> Payout Approved / Paid
                </div>
                <div className="text-lg font-extrabold text-sky-900 mt-1">
                  ₹{Number(paymentSummary.payoutApproved || 0).toLocaleString('en-IN')}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-100">
                <div className="text-[10px] font-bold uppercase text-amber-700 flex items-center gap-1">
                  <Clock3 size={11} /> Payout Needed To Be Done
                </div>
                <div className="text-lg font-extrabold text-amber-900 mt-1">
                  ₹{Number(paymentSummary.payoutPending || 0).toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="h-56 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summaryChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} />
                  <Tooltip
                    formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Amount']}
                    contentStyle={{ fontSize: '12px', borderRadius: '10px', borderColor: '#E2E8F0' }}
                  />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                    {summaryChartData.map((entry, idx) => (
                      <Cell key={entry.name} fill={SUMMARY_COLORS[idx % SUMMARY_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* STATISTIC 2: Platform Profit (Platform Fee + Subscriptions) vs Payout Outflow */}
        <div className="bg-white rounded-2xl border border-[#E3EBE5] shadow-xs overflow-hidden flex flex-col">
          <div className="px-6 py-4 bg-[#FAFBF9] border-b border-[#E3EBE5] flex items-center justify-between">
            <div>
              <h3 className="font-serif text-base font-bold text-[#0F2E23] flex items-center gap-2">
                <TrendingUp size={16} className="text-indigo-700" />
                2. Platform Profit (Fee + Subscriptions) vs Payouts
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Bar graph comparing platform profit sources against payout disbursements
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold uppercase">
              Net Profit: ₹{Number(profitAndOutflow.totalRevenueProfit || 0).toLocaleString('en-IN')}
            </span>
          </div>

          <div className="p-6 space-y-5 flex-1">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                <div className="text-[10px] font-bold uppercase text-emerald-700">Platform Fee</div>
                <div className="text-base font-extrabold text-emerald-900 mt-1">
                  ₹{Number(profitAndOutflow.platformFeeProfit || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-100">
                <div className="text-[10px] font-bold uppercase text-indigo-700">Subscriptions</div>
                <div className="text-base font-extrabold text-indigo-900 mt-1">
                  ₹{Number(profitAndOutflow.subscriptionRevenue || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-100">
                <div className="text-[10px] font-bold uppercase text-sky-700">Payout Outflow</div>
                <div className="text-base font-extrabold text-sky-900 mt-1">
                  ₹{Number(profitAndOutflow.totalPayoutOutflow || 0).toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="h-56 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={profitBarData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} />
                  <Tooltip
                    formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Amount']}
                    contentStyle={{ fontSize: '12px', borderRadius: '10px', borderColor: '#E2E8F0' }}
                  />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                    {profitBarData.map((entry, idx) => (
                      <Cell key={entry.name} fill={PROFIT_COLORS[idx % PROFIT_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Month-wise / Date-wise Payment Ledger Breakdown Table */}
      <div className="bg-white rounded-2xl border border-[#E3EBE5] shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-[#FAFBF9]">
          <div>
            <h4 className="font-bold text-sm text-[#0F2E23]">
              Historical Financial Report ({timelineMode === 'month' ? 'Month-wise' : 'Date-wise'})
            </h4>
            <p className="text-[11px] text-slate-500">
              Click any row or use the traverser above to inspect payment data by day or month.
            </p>
          </div>
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setTimelineMode('month')}
              className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                timelineMode === 'month' ? 'bg-white text-[#0F2E23] shadow-2xs' : 'text-slate-500'
              }`}
            >
              By Month
            </button>
            <button
              type="button"
              onClick={() => setTimelineMode('date')}
              className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                timelineMode === 'date' ? 'bg-white text-[#0F2E23] shadow-2xs' : 'text-slate-500'
              }`}
            >
              By Date
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-100">
              <tr>
                <th className="py-3 px-4">{timelineMode === 'month' ? 'Month' : 'Date'}</th>
                <th className="py-3 px-4 text-right">Provider Inflow</th>
                <th className="py-3 px-4 text-right">Platform Fee</th>
                <th className="py-3 px-4 text-right">Subscriptions</th>
                <th className="py-3 px-4 text-right">Total Profit</th>
                <th className="py-3 px-4 text-right">Payout Paid</th>
                <th className="py-3 px-4 text-right">Payout Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeTimeline.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    No financial records found for this period.
                  </td>
                </tr>
              ) : (
                activeTimeline.map((row) => (
                  <tr
                    key={row.key}
                    onClick={() => {
                      if (timelineMode === 'month' && /^\d{4}-\d{2}$/.test(row.key)) {
                        setSelectedMonth(row.key);
                        setPeriodMode('month');
                      } else if (timelineMode === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(row.key)) {
                        setSelectedDate(row.key);
                        setPeriodMode('day');
                      }
                    }}
                    className="hover:bg-slate-50/80 cursor-pointer transition"
                  >
                    <td className="py-3 px-4 font-bold text-slate-800">
                      {timelineMode === 'month' ? formatMonthLabel(row.key) : row.key}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-800">
                      ₹{Number(row.inflow || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-emerald-700">
                      ₹{Number(row.platformFee || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-indigo-700">
                      ₹{Number(row.subscription || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold text-[#0F2E23]">
                      ₹{Number(row.profit || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-sky-700">
                      ₹{Number(row.payoutPaid || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-amber-700">
                      ₹{Number(row.payoutPending || 0).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default FinanceAnalyticsView;

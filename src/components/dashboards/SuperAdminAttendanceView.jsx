import React, { useState, useEffect, useMemo } from 'react';
import {
  Search, ChevronLeft, ChevronRight, Calendar, LogIn, LogOut,
  Clock, Download, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';
import { hrApiRequest } from '../../services/hrApi.js';

const formatTimeDisplay = (iso) => {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).toLowerCase();
};

const formatExactTimestamp = (iso) => {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
};

const formatDateLabel = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

const escapeXml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const SuperAdminAttendanceView = () => {
  const [selectedDate, setSelectedDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [records, setRecords] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const getReqHeaders = () => {
    const crmTok = localStorage.getItem('joshpetshub_crm_token');
    const saTok = localStorage.getItem('joshpetshub_token');
    const token = crmTok || saTok || 'demo-superadmin-token';
    return {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      }
    };
  };

  const loadAttendance = async (dateStr = selectedDate) => {
    setLoading(true);
    try {
      const res = await hrApiRequest(`/attendance?date=${encodeURIComponent(dateStr)}`, getReqHeaders());
      if (res?.success) {
        setRecords(Array.isArray(res.records) ? res.records : []);
        setHistory(Array.isArray(res.history) ? res.history : []);
      }
    } catch (err) {
      toast.error('Failed to load attendance data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttendance(selectedDate);
  }, [selectedDate]);

  const shiftDate = (deltaDays) => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    dt.setDate(dt.getDate() + deltaDays);
    setSelectedDate(dt.toLocaleDateString('en-CA'));
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = !q
      ? records
      : records.filter(
          (r) =>
            (r.name || '').toLowerCase().includes(q) ||
            (r.roleName || '').toLowerCase().includes(q) ||
            (r.email || '').toLowerCase().includes(q)
        );
    // Sort Present/Late first by latest loginTime, then Absent
    return [...list].sort((a, b) => {
      if (a.loginTime && !b.loginTime) return -1;
      if (!a.loginTime && b.loginTime) return 1;
      if (a.loginTime && b.loginTime) {
        return new Date(b.loginTime) - new Date(a.loginTime);
      }
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [records, searchQuery]);

  const handleDownloadExcel = () => {
    const rowsToExport = history.length > 0 ? history : records;
    if (rowsToExport.length === 0) {
      toast.error('No attendance records available to export.');
      return;
    }

    const headers = [
      'Date',
      'Employee Name',
      'Email',
      'Role',
      'Department',
      'Status',
      'Exact Login Time',
      'Exact Logout Time',
      'Total Hours'
    ];

    const xmlRows = [
      `<Row>${headers.map((h) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`).join('')}</Row>`,
      ...rowsToExport.map((r) => {
        const vals = [
          r.date || selectedDate,
          r.name || 'Employee',
          r.email || '',
          r.roleName || 'CRM Staff',
          r.department || '',
          r.status || 'Absent',
          formatExactTimestamp(r.loginTime),
          formatExactTimestamp(r.logoutTime),
          r.totalHours || '-'
        ];
        return `<Row>${vals.map((v) => `<Cell><Data ss:Type="String">${escapeXml(v)}</Data></Cell>`).join('')}</Row>`;
      })
    ].join('');

    const workbookXml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Header">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0F2E23" ss:Pattern="Solid"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="Attendance Report">
    <Table>
      ${xmlRows}
    </Table>
  </Worksheet>
</Workbook>`;

    const blob = new Blob([workbookXml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `crm_attendance_report_${selectedDate}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Attendance Excel report downloaded!');
  };

  const getStatusBadge = (status) => {
    if (status === 'Present') {
      return 'bg-emerald-50 text-emerald-700';
    }
    if (status === 'Late') {
      return 'bg-amber-50 text-amber-700';
    }
    return 'bg-gray-100 text-gray-500';
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Header + Excel Export */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0F2E23]">Attendance Tracker</h2>
          <p className="text-sm text-gray-500 mt-1">
            Monitor employee daily punch-ins, punch-outs, and total working hours.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadAttendance(selectedDate)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white border border-gray-200 hover:bg-gray-50 text-xs font-semibold text-gray-700 transition cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#0F2E23] hover:bg-[#1a4a39] text-white text-xs font-semibold shadow-sm transition cursor-pointer"
          >
            <Download size={14} />
            Download Excel Report
          </button>
        </div>
      </div>

      {/* Search & Date Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative w-full sm:w-96">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name or role..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-full text-sm focus:outline-none focus:border-primary"
          />
        </div>

        <div className="inline-flex items-center gap-2 bg-white border border-gray-200 rounded-full px-3 py-2 shadow-2xs">
          <button
            type="button"
            onClick={() => shiftDate(-1)}
            className="p-1 rounded-full hover:bg-gray-100 text-gray-500 transition cursor-pointer"
            title="Previous day"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="flex items-center gap-2 px-2 text-xs font-semibold text-gray-800">
            <Calendar size={15} className="text-blue-600" />
            <span>{formatDateLabel(selectedDate)}</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="w-4 h-4 opacity-0 absolute cursor-pointer"
              aria-label="Select date"
            />
          </div>
          <button
            type="button"
            onClick={() => shiftDate(1)}
            className="p-1 rounded-full hover:bg-gray-100 text-gray-500 transition cursor-pointer"
            title="Next day"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Attendance Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/80 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                <th className="py-3.5 px-5">EMPLOYEE</th>
                <th className="py-3.5 px-5">STATUS</th>
                <th className="py-3.5 px-5">LOGIN TIME</th>
                <th className="py-3.5 px-5">LOGOUT TIME</th>
                <th className="py-3.5 px-5">TOTAL HOURS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading && filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-gray-400 text-xs">
                    <RefreshCw size={18} className="animate-spin inline mr-2" />
                    Loading attendance records...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-gray-400 text-xs">
                    No employees found.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const displayName = rec.name || 'Employee';
                  const initial = displayName.charAt(0).toUpperCase();
                  return (
                    <tr key={rec.staffId || rec.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-bold shrink-0">
                            {initial}
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900 leading-tight">{displayName}</p>
                            <p className="text-[11px] text-gray-400 mt-0.5">{rec.roleName || 'CRM Staff'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-5">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-[11px] font-semibold ${getStatusBadge(rec.status)}`}
                        >
                          {rec.status}
                        </span>
                      </td>
                      <td className="py-4 px-5 text-xs font-medium text-gray-800">
                        {rec.loginTime ? (
                          <span className="inline-flex items-center gap-1.5">
                            <LogIn size={14} className="text-emerald-600" />
                            {formatTimeDisplay(rec.loginTime)}
                          </span>
                        ) : (
                          <span className="text-gray-400">--:--</span>
                        )}
                      </td>
                      <td className="py-4 px-5 text-xs font-medium text-gray-800">
                        {rec.logoutTime ? (
                          <span className="inline-flex items-center gap-1.5">
                            <LogOut size={14} className="text-amber-500" />
                            {formatTimeDisplay(rec.logoutTime)}
                          </span>
                        ) : (
                          <span className="text-gray-400">--:--</span>
                        )}
                      </td>
                      <td className="py-4 px-5 text-xs text-gray-600">
                        {rec.totalHours && rec.totalHours !== '-' ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Clock size={14} className="text-gray-400" />
                            {rec.totalHours}
                          </span>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default SuperAdminAttendanceView;

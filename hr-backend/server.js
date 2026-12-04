import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import jwt from 'jsonwebtoken';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = process.env.PORT || 5002;
const JWT_SECRET = process.env.JWT_SECRET || 'joshpetshub_prod_secure_jwt_secret_99f38e789a24c7f0b12da459e81b67f132e';

const DATA_DIR = path.join(__dirname, 'data');
const ATTENDANCE_FILE = path.join(DATA_DIR, 'attendance.json');
const LEAVES_FILE = path.join(DATA_DIR, 'leaves.json');
const WORK_REPORTS_FILE = path.join(DATA_DIR, 'work_reports.json');
const TASKS_FILE = path.join(DATA_DIR, 'tasks.json');
const PAYROLL_FILE = path.join(DATA_DIR, 'payroll.json');
const CRM_USERS_FILE = path.join(__dirname, '../server/data/crm_users.json');

const supabase =
  process.env.SUPABASE_URL && process.env.SUPABASE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY)
    : null;

app.use(
  cors({
    origin: [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'https://www.joshpetshub.com',
      'https://joshpetshub.com',
      process.env.CLIENT_URL
    ].filter(Boolean),
    credentials: true
  })
);
app.use(express.json());

// JSON File Helpers
const readJson = (filePath, fallback = []) => {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8') || '[]');
    }
  } catch (err) {
    console.warn(`[HR-Backend] Error reading ${filePath}:`, err?.message);
  }
  return fallback;
};

const writeJson = (filePath, data) => {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.warn(`[HR-Backend] Error writing ${filePath}:`, err?.message);
  }
};

const ATTENDANCE_LATE_HOUR = 10;
const ATTENDANCE_LATE_MINUTE = 15;

const toLocalDateKey = (dateInput = new Date()) => {
  const d = new Date(dateInput);
  return Number.isNaN(d.getTime()) ? new Date().toLocaleDateString('en-CA') : d.toLocaleDateString('en-CA');
};

// Seed initial data if hr-backend/data is empty
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(ATTENDANCE_FILE)) writeJson(ATTENDANCE_FILE, []);
if (!fs.existsSync(LEAVES_FILE)) writeJson(LEAVES_FILE, []);
if (!fs.existsSync(WORK_REPORTS_FILE)) writeJson(WORK_REPORTS_FILE, []);
if (!fs.existsSync(TASKS_FILE)) {
  writeJson(TASKS_FILE, [
    {
      id: 'task_001',
      title: 'Review employee onboarding verification for new Application Support staff',
      priority: 'High Priority',
      assignedTo: 'Application Support',
      status: 'Pending',
      completed: false,
      dueDate: toLocalDateKey(),
      createdAt: new Date().toISOString()
    },
    {
      id: 'task_002',
      title: 'Run weekly database indexing check and verify CRM API response times',
      priority: 'Medium Priority',
      assignedTo: 'Developer',
      status: 'Pending',
      completed: false,
      dueDate: toLocalDateKey(),
      createdAt: new Date().toISOString()
    },
    {
      id: 'task_003',
      title: 'Check pending leave approvals and notify department heads',
      priority: 'Medium Priority',
      assignedTo: 'HR',
      status: 'Completed',
      completed: true,
      dueDate: toLocalDateKey(),
      createdAt: new Date().toISOString()
    }
  ]);
}

const computeShiftHours = (shiftStart = '10:00', shiftEnd = '19:00', explicitHours = null) => {
  if (explicitHours && Number(explicitHours) > 0) return Number(explicitHours);
  const [sh, sm] = String(shiftStart || '10:00').split(':').map(Number);
  const [eh, em] = String(shiftEnd || '19:00').split(':').map(Number);
  if (Number.isNaN(sh) || Number.isNaN(eh)) return 8;
  let diffMins = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
  if (diffMins <= 0) diffMins += 24 * 60;
  return Number((diffMins / 60).toFixed(2));
};

const computeAttendanceStatus = (isoTime, shiftStart = null) => {
  const d = new Date(isoTime);
  if (Number.isNaN(d.getTime())) return 'Present';
  const h = d.getHours();
  const m = d.getMinutes();

  let lateHour = ATTENDANCE_LATE_HOUR;
  let lateMinute = ATTENDANCE_LATE_MINUTE;

  if (shiftStart && /^\d{1,2}:\d{2}$/.test(String(shiftStart).trim())) {
    const [sh, sm] = String(shiftStart).trim().split(':').map(Number);
    const totalGraceMins = sh * 60 + sm + 15; // 15-min grace period after shift start
    lateHour = Math.floor(totalGraceMins / 60) % 24;
    lateMinute = totalGraceMins % 60;
  }

  return h > lateHour || (h === lateHour && m > lateMinute) ? 'Late' : 'Present';
};

const fetchEmployeeRoster = async () => {
  const localUsers = readJson(CRM_USERS_FILE, []);
  const localMap = new Map(localUsers.map((u) => [u.id, u]));

  let roster = [];
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('crm_users')
        .select('*')
        .order('created_at', { ascending: true });
      if (!error && Array.isArray(data) && data.length > 0) {
        roster = data.map((s) => {
          const local =
            localMap.get(s.id) ||
            localUsers.find((u) => u.email && s.email && u.email.toLowerCase() === s.email.toLowerCase());
          const shiftStart = local?.shiftStart || s.shiftStart || '10:00';
          const shiftEnd = local?.shiftEnd || s.shiftEnd || '19:00';
          return {
            ...s,
            roleId: s.role_id || s.roleId,
            roleName: s.role_name || s.roleName || 'CRM Staff',
            isActive: s.is_active !== undefined ? s.is_active : s.isActive,
            lastLogin: s.last_login || s.lastLogin || local?.lastLogin || null,
            shiftName: local?.shiftName || s.shiftName || 'General Shift',
            shiftStart,
            shiftEnd,
            shiftHours: computeShiftHours(shiftStart, shiftEnd, local?.shiftHours || s.shiftHours),
            monthlySalary: Number(local?.monthlySalary || s.monthlySalary) || 30000
          };
        });
      }
    } catch (err) {
      console.warn('[HR-Backend] Supabase crm_users fetch note:', err?.message);
    }
  }

  if (roster.length === 0 && localUsers.length > 0) {
    roster = localUsers.map((s) => {
      const shiftStart = s.shiftStart || '10:00';
      const shiftEnd = s.shiftEnd || '19:00';
      return {
        ...s,
        roleId: s.role_id || s.roleId,
        roleName: s.role_name || s.roleName || 'CRM Staff',
        isActive: s.is_active !== undefined ? s.is_active : s.isActive,
        lastLogin: s.last_login || s.lastLogin || null,
        shiftName: s.shiftName || 'General Shift',
        shiftStart,
        shiftEnd,
        shiftHours: computeShiftHours(shiftStart, shiftEnd, s.shiftHours),
        monthlySalary: Number(s.monthlySalary) || 30000
      };
    });
  } else if (localUsers.length > 0) {
    // Include any newly created local staff not yet in Supabase
    const rosterIds = new Set(roster.map((r) => r.id));
    localUsers.forEach((s) => {
      if (!rosterIds.has(s.id)) {
        const shiftStart = s.shiftStart || '10:00';
        const shiftEnd = s.shiftEnd || '19:00';
        roster.push({
          ...s,
          roleId: s.role_id || s.roleId,
          roleName: s.role_name || s.roleName || 'CRM Staff',
          isActive: s.is_active !== undefined ? s.is_active : s.isActive,
          shiftName: s.shiftName || 'General Shift',
          shiftStart,
          shiftEnd,
          shiftHours: computeShiftHours(shiftStart, shiftEnd, s.shiftHours),
          monthlySalary: Number(s.monthlySalary) || 30000
        });
      }
    });
  }

  return roster;
};

const resolveCaller = async (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.split(' ')[1];
  if (!token) return null;

  if (token === 'demo-superadmin-token' || token === 'crm-superadmin-token') {
    return {
      id: 'superadmin_root',
      name: 'Super Administrator',
      email: 'superadmin@joshpetshub.com',
      roleName: 'Super Administrator',
      department: 'Operations & Administration',
      isSuperAdmin: true,
      isGlobal: true,
      isDeptHead: true
    };
  }

  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (_) {
    return null;
  }

  if (
    decoded.role === 'SUPERADMIN' ||
    decoded.role === 'ADMIN' ||
    decoded.email === 'superadmin@joshpetshub.com' ||
    decoded.email === 'admin@joshpetshub.com'
  ) {
    return {
      id: decoded.id || 'superadmin_root',
      name: decoded.name || 'Super Administrator',
      email: decoded.email || 'superadmin@joshpetshub.com',
      roleName: 'Super Administrator',
      department: 'Operations & Administration',
      isSuperAdmin: true,
      isGlobal: true,
      isDeptHead: true
    };
  }

  const roster = await fetchEmployeeRoster();
  const staffMember = roster.find(
    (s) => s.id === decoded.id || (s.email && decoded.email && s.email.toLowerCase() === decoded.email.toLowerCase())
  );

  const roleName = staffMember?.roleName || decoded.roleName || 'CRM Staff';
  const department = staffMember?.department || decoded.department || '';
  const isDeptHead = Boolean(
    staffMember?.isHead ||
      staffMember?.designationId?.endsWith('_head') ||
      staffMember?.roleId === 'crm_role_finance' ||
      staffMember?.roleId === 'crm_role_marketing' ||
      roleName.toLowerCase().includes('manager') ||
      (decoded.roleName || '').toLowerCase().includes('manager') ||
      roleName.toLowerCase() === 'admin'
  );
  const isGlobal = staffMember?.roleId === 'crm_role_admin' || roleName.toLowerCase() === 'admin';

  return {
    id: staffMember?.id || decoded.id,
    name: staffMember?.name || staffMember?.fullName || decoded.name || 'CRM Staff',
    email: staffMember?.email || decoded.email || '',
    roleId: staffMember?.roleId || decoded.roleId || '',
    roleName,
    department,
    isSuperAdmin: false,
    isGlobal,
    isDeptHead: isDeptHead || isGlobal
  };
};

// Health Check
app.get('/api/hr/health', (req, res) => {
  res.json({ success: true, service: 'joshpetshub-hr-backend', port: PORT });
});

// =========================================================================
// ATTENDANCE ENDPOINTS
// =========================================================================

app.post('/api/hr/attendance/login', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    const bodyUser = req.body || {};
    const staffId = caller?.id || bodyUser.id;
    if (!staffId || caller?.isSuperAdmin) {
      return res.json({ success: true, skipped: true });
    }

    const timestamp = bodyUser.timestamp || new Date().toISOString();
    const dateKey = toLocalDateKey(timestamp);
    const list = readJson(ATTENDANCE_FILE, []);
    const idx = list.findIndex((r) => r.staffId === staffId && r.date === dateKey);

    const empName = caller?.name || bodyUser.name || 'CRM Staff';
    const empEmail = caller?.email || bodyUser.email || '';
    const empRole = caller?.roleName || bodyUser.roleName || 'CRM Staff';
    const empDept = caller?.department || bodyUser.department || '';
    const roster = await fetchEmployeeRoster();
    const matchedStaff = roster.find((r) => r.id === staffId || (empEmail && r.email?.toLowerCase() === empEmail.toLowerCase()));
    const empShiftStart = matchedStaff?.shiftStart || bodyUser.shiftStart || '10:00';

    if (idx === -1) {
      list.unshift({
        id: `att_${staffId}_${dateKey}`,
        staffId,
        name: empName,
        email: empEmail,
        roleName: empRole,
        department: empDept,
        date: dateKey,
        loginTime: timestamp,
        logoutTime: null,
        status: computeAttendanceStatus(timestamp, empShiftStart)
      });
    } else {
      const existing = list[idx];
      const earliestLogin =
        existing.loginTime && new Date(existing.loginTime) < new Date(timestamp)
          ? existing.loginTime
          : timestamp;
      list[idx] = {
        ...existing,
        name: empName,
        roleName: empRole,
        department: empDept,
        loginTime: earliestLogin,
        logoutTime: null,
        status: computeAttendanceStatus(earliestLogin, empShiftStart)
      };
    }

    writeJson(ATTENDANCE_FILE, list);
    return res.json({ success: true, date: dateKey });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/hr/attendance/logout', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller?.id || caller?.isSuperAdmin) {
      return res.json({ success: true, skipped: true });
    }

    const timestamp = new Date().toISOString();
    const dateKey = toLocalDateKey(timestamp);
    const list = readJson(ATTENDANCE_FILE, []);
    const idx = list.findIndex((r) => r.staffId === caller.id && r.date === dateKey);

    if (idx !== -1) {
      list[idx] = { ...list[idx], logoutTime: timestamp };
    } else {
      list.unshift({
        id: `att_${caller.id}_${dateKey}`,
        staffId: caller.id,
        name: caller.name,
        email: caller.email,
        roleName: caller.roleName,
        department: caller.department,
        date: dateKey,
        loginTime: timestamp,
        logoutTime: timestamp,
        status: computeAttendanceStatus(timestamp)
      });
    }

    writeJson(ATTENDANCE_FILE, list);
    return res.json({ success: true, date: dateKey });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/hr/attendance', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller || (!caller.isSuperAdmin && !caller.isGlobal && !caller.isDeptHead)) {
      return res.status(403).json({ success: false, message: 'Admin or Department Manager access required.' });
    }

    const selectedDate = (req.query.date || toLocalDateKey()).slice(0, 10);
    const roster = await fetchEmployeeRoster();
    const attendanceLog = readJson(ATTENDANCE_FILE, []);

    const calcTotalHours = (loginIso, logoutIso) => {
      if (!loginIso || !logoutIso) return '-';
      const diffMs = new Date(logoutIso).getTime() - new Date(loginIso).getTime();
      if (Number.isNaN(diffMs) || diffMs < 0) return '-';
      return `${(diffMs / 3600000).toFixed(1)} hrs`;
    };

    const dailyRecords = roster.map((s) => {
      const entry = attendanceLog.find((a) => a.staffId === s.id && a.date === selectedDate);
      const lastLoginDate = s.lastLogin ? toLocalDateKey(s.lastLogin) : null;

      if (entry) {
        return {
          id: entry.id,
          staffId: s.id,
          name: s.name || s.fullName || entry.name,
          email: s.email,
          roleName: s.roleName || entry.roleName || 'CRM Staff',
          department: s.department || entry.department || '',
          date: selectedDate,
          status: entry.status || computeAttendanceStatus(entry.loginTime, s.shiftStart),
          loginTime: entry.loginTime,
          logoutTime: entry.logoutTime || null,
          totalHours: calcTotalHours(entry.loginTime, entry.logoutTime),
          shiftStart: s.shiftStart || '10:00',
          shiftEnd: s.shiftEnd || '19:00'
        };
      }

      if (lastLoginDate === selectedDate && s.lastLogin) {
        return {
          id: `att_${s.id}_${selectedDate}`,
          staffId: s.id,
          name: s.name || s.fullName || 'CRM Staff',
          email: s.email,
          roleName: s.roleName || 'CRM Staff',
          department: s.department || '',
          date: selectedDate,
          status: computeAttendanceStatus(s.lastLogin, s.shiftStart),
          loginTime: s.lastLogin,
          logoutTime: null,
          totalHours: '-',
          shiftStart: s.shiftStart || '10:00',
          shiftEnd: s.shiftEnd || '19:00'
        };
      }

      return {
        id: `att_${s.id}_${selectedDate}`,
        staffId: s.id,
        name: s.name || s.fullName || 'CRM Staff',
        email: s.email,
        roleName: s.roleName || 'CRM Staff',
        department: s.department || '',
        date: selectedDate,
        status: 'Absent',
        loginTime: null,
        logoutTime: null,
        totalHours: '-'
      };
    });

    const historyMap = new Map();
    attendanceLog.forEach((a) => {
      historyMap.set(`${a.staffId}_${a.date}`, {
        ...a,
        totalHours: calcTotalHours(a.loginTime, a.logoutTime)
      });
    });
    roster.forEach((s) => {
      if (s.lastLogin) {
        const dKey = toLocalDateKey(s.lastLogin);
        const key = `${s.id}_${dKey}`;
        if (!historyMap.has(key)) {
          historyMap.set(key, {
            id: `att_${s.id}_${dKey}`,
            staffId: s.id,
            name: s.name || s.fullName || 'CRM Staff',
            email: s.email,
            roleName: s.roleName || 'CRM Staff',
            department: s.department || '',
            date: dKey,
            status: computeAttendanceStatus(s.lastLogin),
            loginTime: s.lastLogin,
            logoutTime: null,
            totalHours: '-'
          });
        }
      }
    });

    const history = Array.from(historyMap.values()).sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return new Date(b.loginTime || 0) - new Date(a.loginTime || 0);
    });

    return res.json({ success: true, date: selectedDate, records: dailyRecords, history });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// =========================================================================
// LEAVE MANAGEMENT ENDPOINTS
// =========================================================================

app.get('/api/hr/leaves', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const allLeaves = readJson(LEAVES_FILE, []);
    let visible = allLeaves;

    const isTeamScope = Boolean(caller.isDeptHead && req.query.scope === 'team');

    if (!caller.isSuperAdmin && !caller.isGlobal && !isTeamScope) {
      if (caller.isDeptHead && caller.department) {
        const callerDept = caller.department.toLowerCase();
        visible = allLeaves.filter((l) => {
          const isOwn =
            l.staffId === caller.id ||
            (l.email && caller.email && l.email.toLowerCase() === caller.email.toLowerCase());
          const lDept = (l.department || '').toLowerCase();
          const sameDept = lDept && (lDept.includes(callerDept) || callerDept.includes(lDept));
          return isOwn || sameDept;
        });
      } else {
        visible = allLeaves.filter(
          (l) =>
            l.staffId === caller.id ||
            (l.email && caller.email && l.email.toLowerCase() === caller.email.toLowerCase())
        );
      }
    }

    visible.sort((a, b) => new Date(b.appliedOn || 0) - new Date(a.appliedOn || 0));
    return res.json({ success: true, leaves: visible });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/hr/leaves', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const { leaveType, startDate, endDate, reason } = req.body;
    if (!startDate || !endDate || !reason?.trim()) {
      return res.status(400).json({ success: false, message: 'Start Date, End Date, and Reason are required.' });
    }

    const sDate = new Date(startDate);
    const eDate = new Date(endDate);
    if (Number.isNaN(sDate.getTime()) || Number.isNaN(eDate.getTime()) || eDate < sDate) {
      return res.status(400).json({ success: false, message: 'End Date must be on or after Start Date.' });
    }

    const totalDays = Math.max(1, Math.round((eDate.getTime() - sDate.getTime()) / 86400000) + 1);
    const nowIso = new Date().toISOString();

    const newLeave = {
      id: `lv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      staffId: caller.id,
      name: caller.name,
      email: caller.email,
      roleName: caller.roleName,
      department: caller.department || 'Operations',
      leaveType: leaveType || 'Casual Leave',
      startDate,
      endDate,
      totalDays,
      reason: reason.trim(),
      status: 'Pending',
      appliedOn: nowIso,
      reviewedBy: null,
      reviewedByRole: null,
      reviewedAt: null
    };

    const leaves = readJson(LEAVES_FILE, []);
    leaves.unshift(newLeave);
    writeJson(LEAVES_FILE, leaves);

    return res.status(201).json({
      success: true,
      message: 'Leave request submitted for approval.',
      leave: newLeave
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/hr/leaves/:id/status', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const { id } = req.params;
    const { status } = req.body;
    if (!['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be Approved or Rejected.' });
    }

    const leaves = readJson(LEAVES_FILE, []);
    const idx = leaves.findIndex((l) => l.id === id);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: 'Leave request not found.' });
    }

    const leave = leaves[idx];
    const isGlobal = caller.isSuperAdmin || caller.isGlobal;
    const sameDept = Boolean(
      caller.isDeptHead &&
        caller.department &&
        leave.department &&
        (leave.department.toLowerCase().includes(caller.department.toLowerCase()) ||
          caller.department.toLowerCase().includes(leave.department.toLowerCase()))
    );

    if (!isGlobal && !sameDept) {
      return res.status(403).json({
        success: false,
        message: 'Only Super Admin or the concerned Department Head can approve/reject this leave.'
      });
    }

    const updated = {
      ...leave,
      status,
      reviewedBy: caller.name || 'Administrator',
      reviewedByRole: caller.roleName || 'Super Administrator',
      reviewedAt: new Date().toISOString()
    };
    leaves[idx] = updated;
    writeJson(LEAVES_FILE, leaves);

    return res.json({
      success: true,
      message: `Leave request ${status.toLowerCase()}.`,
      leave: updated
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// =========================================================================
// DAILY WORK REPORTS ENDPOINTS
// =========================================================================

app.get('/api/hr/work-reports', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const selectedDate = (req.query.date || toLocalDateKey()).slice(0, 10);
    const allReports = readJson(WORK_REPORTS_FILE, []);
    const attendanceLog = readJson(ATTENDANCE_FILE, []);
    const roster = await fetchEmployeeRoster();

    const todayKey = toLocalDateKey();
    const myTodayReport = allReports.find(
      (r) =>
        r.date === todayKey &&
        (r.staffId === caller.id ||
          (r.email && caller.email && r.email.toLowerCase() === caller.email.toLowerCase()))
    );

    const isTeamScope = Boolean(caller.isDeptHead && req.query.scope === 'team');

    if (!caller.isSuperAdmin && !caller.isGlobal && !isTeamScope) {
      const ownAtt = attendanceLog.find(
        (a) =>
          a.date === todayKey &&
          (a.staffId === caller.id ||
            (a.email && caller.email && a.email.toLowerCase() === caller.email.toLowerCase()))
      );
      const rosterSelf = roster.find(
        (s) =>
          s.id === caller.id ||
          (s.email && caller.email && s.email.toLowerCase() === caller.email.toLowerCase())
      );
      const todayLoginTime =
        ownAtt?.loginTime ||
        (rosterSelf?.lastLogin && toLocalDateKey(rosterSelf.lastLogin) === todayKey ? rosterSelf.lastLogin : null);

      const ownReports = allReports
        .filter(
          (r) =>
            r.staffId === caller.id ||
            (r.email && caller.email && r.email.toLowerCase() === caller.email.toLowerCase())
        )
        .sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
      return res.json({
        success: true,
        date: selectedDate,
        hasSubmittedToday: Boolean(myTodayReport),
        todayLoginTime,
        reports: ownReports
      });
    }

    // Super Admin / Global / Department Manager (team scope) view for selectedDate
    const matchesCallerDept = (deptVal) => {
      if (caller.isSuperAdmin || caller.isGlobal) return true;
      const d = (deptVal || '').toLowerCase();
      const cd = (caller.department || '').toLowerCase();
      if (!d || !cd) return false;
      return d.includes(cd) || cd.includes(d);
    };

    const dateReports = allReports
      .filter((r) => r.date === selectedDate && matchesCallerDept(r.department))
      .sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));

    const submittedStaffIds = new Set(dateReports.map((r) => r.staffId));
    const submittedEmails = new Set(dateReports.map((r) => (r.email || '').toLowerCase()).filter(Boolean));

    // Employees who logged in on selectedDate without submitting a Daily Work Report
    const pendingMap = new Map();
    attendanceLog
      .filter((a) => a.date === selectedDate && a.loginTime && matchesCallerDept(a.department))
      .forEach((a) => {
        const emailLower = (a.email || '').toLowerCase();
        if (!submittedStaffIds.has(a.staffId) && (!emailLower || !submittedEmails.has(emailLower))) {
          pendingMap.set(a.staffId, {
            staffId: a.staffId,
            name: a.name,
            email: a.email,
            roleName: a.roleName,
            department: a.department,
            loginTime: a.loginTime
          });
        }
      });

    roster.forEach((s) => {
      if (s.lastLogin && toLocalDateKey(s.lastLogin) === selectedDate && matchesCallerDept(s.department)) {
        const emailLower = (s.email || '').toLowerCase();
        if (!submittedStaffIds.has(s.id) && (!emailLower || !submittedEmails.has(emailLower)) && !pendingMap.has(s.id)) {
          pendingMap.set(s.id, {
            staffId: s.id,
            name: s.name || s.fullName,
            email: s.email,
            roleName: s.roleName,
            department: s.department,
            loginTime: s.lastLogin
          });
        }
      }
    });

    const pendingEmployees = Array.from(pendingMap.values());
    const totalHrs = dateReports.reduce((sum, r) => sum + Number(r.hoursLogged || 0), 0);
    const avgHoursLogged = dateReports.length > 0 ? Number((totalHrs / dateReports.length).toFixed(1)) : 0;
    const reviewedCount = dateReports.filter((r) => r.status === 'Reviewed').length;

    return res.json({
      success: true,
      date: selectedDate,
      reports: dateReports,
      pendingEmployees,
      metrics: {
        submittedCount: dateReports.length,
        pendingCount: pendingEmployees.length,
        avgHoursLogged,
        reviewedCount
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/hr/work-reports', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const { title, reportText, hoursLogged, date } = req.body;
    if (!reportText?.trim()) {
      return res.status(400).json({ success: false, message: 'Work report details are required.' });
    }

    const reportDate = (date || toLocalDateKey()).slice(0, 10);
    const attendanceLog = readJson(ATTENDANCE_FILE, []);
    const att = attendanceLog.find((a) => a.staffId === caller.id && a.date === reportDate);

    let computedHours = Number(hoursLogged);
    if (Number.isNaN(computedHours) || computedHours <= 0) {
      if (att?.loginTime) {
        const diff = (Date.now() - new Date(att.loginTime).getTime()) / 3600000;
        computedHours = Math.max(0.1, Number(diff.toFixed(2)));
      } else {
        computedHours = 8.0;
      }
    }

    const nowIso = new Date().toISOString();
    const newReport = {
      id: `wr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      staffId: caller.id,
      name: caller.name,
      email: caller.email,
      roleName: caller.roleName,
      department: caller.department || 'Operations',
      date: reportDate,
      title: (title || `${caller.name} Daily Work Report`).trim(),
      reportText: reportText.trim(),
      hoursLogged: computedHours,
      status: 'Pending Review',
      reviewNote: '',
      reviewedBy: null,
      reviewedAt: null,
      submittedAt: nowIso
    };

    const reports = readJson(WORK_REPORTS_FILE, []);
    reports.unshift(newReport);
    writeJson(WORK_REPORTS_FILE, reports);

    return res.status(201).json({
      success: true,
      message: 'Daily Work Report submitted successfully!',
      report: newReport
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/hr/work-reports/:id/review', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller || (!caller.isSuperAdmin && !caller.isGlobal && !caller.isDeptHead)) {
      return res.status(403).json({ success: false, message: 'Only Super Admin or Department Head can review work reports.' });
    }

    const { id } = req.params;
    const { reviewNote } = req.body;
    if (!reviewNote?.trim()) {
      return res.status(400).json({ success: false, message: 'Review feedback cannot be empty.' });
    }

    const reports = readJson(WORK_REPORTS_FILE, []);
    const idx = reports.findIndex((r) => r.id === id);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: 'Work report not found.' });
    }

    const updated = {
      ...reports[idx],
      status: 'Reviewed',
      reviewNote: reviewNote.trim(),
      reviewedBy: caller.name || 'Super Administrator',
      reviewedAt: new Date().toISOString()
    };
    reports[idx] = updated;
    writeJson(WORK_REPORTS_FILE, reports);

    return res.json({
      success: true,
      message: 'Management review added.',
      report: updated
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/hr/work-reports/:id', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    const { id } = req.params;
    const { reportText, title } = req.body;
    if (!reportText?.trim()) {
      return res.status(400).json({ success: false, message: 'Report text cannot be empty.' });
    }
    const reports = readJson(WORK_REPORTS_FILE, []);
    const idx = reports.findIndex((r) => r.id === id);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: 'Work report not found.' });
    }
    const existing = reports[idx];
    const isOwner =
      existing.staffId === caller.id ||
      (existing.email && caller.email && existing.email.toLowerCase() === caller.email.toLowerCase());
    if (!isOwner && !caller.isSuperAdmin && !caller.isGlobal) {
      return res.status(403).json({ success: false, message: 'Cannot edit another employee’s report.' });
    }
    const updated = {
      ...existing,
      title: title ? title.trim() : existing.title,
      reportText: reportText.trim(),
      editedAt: new Date().toISOString()
    };
    reports[idx] = updated;
    writeJson(WORK_REPORTS_FILE, reports);
    return res.json({ success: true, report: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/hr/work-reports/:id', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    const { id } = req.params;
    const reports = readJson(WORK_REPORTS_FILE, []);
    const existing = reports.find((r) => r.id === id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Work report not found.' });
    }
    const isOwner =
      existing.staffId === caller.id ||
      (existing.email && caller.email && existing.email.toLowerCase() === caller.email.toLowerCase());
    if (!isOwner && !caller.isSuperAdmin && !caller.isGlobal) {
      return res.status(403).json({ success: false, message: 'Cannot delete another employee’s report.' });
    }
    writeJson(WORK_REPORTS_FILE, reports.filter((r) => r.id !== id));
    return res.json({ success: true, message: 'Work report deleted.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// =========================================================================
// DAILY FOLLOW-UP TASKS ENDPOINTS
// =========================================================================

app.get('/api/hr/tasks', async (req, res) => {
  try {
    const tasks = readJson(TASKS_FILE, []);
    return res.json({ success: true, tasks });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/hr/tasks', async (req, res) => {
  try {
    const { title, priority = 'Medium Priority', assignedTo = 'Assign to Self', dueDate } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Task description is required.' });
    }

    const tasks = readJson(TASKS_FILE, []);
    const newTask = {
      id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      priority: priority || 'Medium Priority',
      assignedTo: assignedTo || 'Assign to Self',
      status: 'Pending',
      completed: false,
      dueDate: dueDate || toLocalDateKey(),
      createdAt: new Date().toISOString()
    };

    tasks.unshift(newTask);
    writeJson(TASKS_FILE, tasks);
    return res.status(201).json({ success: true, message: 'Follow-up task created.', task: newTask });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/hr/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const tasks = readJson(TASKS_FILE, []);
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    const current = tasks[idx];
    const completed = req.body.completed !== undefined ? req.body.completed : current.completed;
    const status = req.body.status !== undefined ? req.body.status : (completed ? 'Completed' : 'Pending');

    const updated = {
      ...current,
      ...req.body,
      completed,
      status,
      updatedAt: new Date().toISOString()
    };

    tasks[idx] = updated;
    writeJson(TASKS_FILE, tasks);
    return res.json({ success: true, message: 'Task updated.', task: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/hr/tasks/completed', async (req, res) => {
  try {
    const tasks = readJson(TASKS_FILE, []);
    const remaining = tasks.filter((t) => !t.completed);
    writeJson(TASKS_FILE, remaining);
    return res.json({ success: true, message: 'Completed tasks cleared.', remainingCount: remaining.length });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/hr/tasks/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const tasks = readJson(TASKS_FILE, []);
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: 'Task not found.' });
    }

    const filtered = tasks.filter((t) => t.id !== id);
    writeJson(TASKS_FILE, filtered);
    return res.json({ success: true, message: 'Task deleted.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// =========================================================================
// CRM ROLES ENDPOINT
// =========================================================================
app.get('/api/hr/roles', async (req, res) => {
  try {
    const rolesFile = path.join(__dirname, '../server/data/crm_roles.json');
    const rolesData = readJson(rolesFile, []);
    const roleNames = Array.from(new Set(rolesData.map((r) => r.name).filter(Boolean)));
    return res.json({ success: true, roles: roleNames });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// =========================================================================
// SHIFT & ATTENDANCE-BASED PAYROLL ENDPOINTS (INTEGRATED IN HR BACKEND)
// =========================================================================

const readPayrollDb = () => {
  const db = readJson(PAYROLL_FILE, null);
  if (db && typeof db === 'object' && Array.isArray(db.runs)) {
    return { runs: db.runs, agreements: db.agreements || {} };
  }
  return { runs: [], agreements: {} };
};

const writePayrollDb = (db) => {
  writeJson(PAYROLL_FILE, db);
};

const round2 = (val) => Math.round((Number(val) + Number.EPSILON) * 100) / 100;

const buildEmployeeAgreement = (emp, savedAgreements = {}) => {
  const saved = savedAgreements[emp.id] || {};
  const shiftStart = saved.shift_start || emp.shiftStart || '10:00';
  const shiftEnd = saved.shift_end || emp.shiftEnd || '19:00';
  const shiftHours = computeShiftHours(shiftStart, shiftEnd, saved.shift_hours || emp.shiftHours);
  const monthlySalary = Number(saved.monthly_base_salary || emp.monthlySalary) || 30000;
  const stdHours = Number(saved.standard_monthly_scheduled_hours) || Math.round(22 * shiftHours);

  return {
    id: `agr_${emp.id}`,
    employee_id: emp.id,
    employee_name: emp.name || emp.fullName || 'CRM Staff',
    email: emp.email || '',
    department: emp.department || 'Operations',
    role: emp.roleName || 'CRM Staff',
    agreement_type: saved.agreement_type || 'MONTHLY_SALARIED',
    monthly_base_salary: monthlySalary,
    shift_name: saved.shift_name || emp.shiftName || 'General Shift',
    shift_start: shiftStart,
    shift_end: shiftEnd,
    shift_hours: shiftHours,
    standard_monthly_scheduled_hours: stdHours
  };
};

app.get('/api/hr/payroll/agreements', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller || (!caller.isSuperAdmin && !caller.isGlobal && !caller.isDeptHead)) {
      return res.status(403).json({ success: false, message: 'Super Admin or Manager access required.' });
    }
    const roster = await fetchEmployeeRoster();
    const db = readPayrollDb();
    const agreements = roster.map((emp) => buildEmployeeAgreement(emp, db.agreements));
    return res.json({ success: true, agreements });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/hr/payroll/agreements/:employeeId', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller || (!caller.isSuperAdmin && !caller.isGlobal)) {
      return res.status(403).json({ success: false, message: 'Super Admin access required.' });
    }

    const { employeeId } = req.params;
    const {
      monthly_base_salary,
      standard_monthly_scheduled_hours,
      agreement_type,
      shift_name,
      shift_start,
      shift_end,
      shift_hours
    } = req.body || {};

    const db = readPayrollDb();
    const prev = db.agreements[employeeId] || {};
    const nextStart = shift_start || prev.shift_start || '10:00';
    const nextEnd = shift_end || prev.shift_end || '19:00';
    const nextShiftHrs = computeShiftHours(nextStart, nextEnd, shift_hours || prev.shift_hours);
    const nextSalary = monthly_base_salary !== undefined ? Number(monthly_base_salary) : (prev.monthly_base_salary || 30000);
    const nextStdHours =
      standard_monthly_scheduled_hours !== undefined
        ? Number(standard_monthly_scheduled_hours)
        : (prev.standard_monthly_scheduled_hours || Math.round(22 * nextShiftHrs));

    db.agreements[employeeId] = {
      ...prev,
      agreement_type: agreement_type || prev.agreement_type || 'MONTHLY_SALARIED',
      monthly_base_salary: nextSalary,
      shift_name: shift_name || prev.shift_name || 'General Shift',
      shift_start: nextStart,
      shift_end: nextEnd,
      shift_hours: nextShiftHrs,
      standard_monthly_scheduled_hours: nextStdHours,
      updated_at: new Date().toISOString()
    };
    writePayrollDb(db);

    // Sync shift & salary back to server/data/crm_users.json so Manage Employees & Payroll stay 100% synced
    const localUsers = readJson(CRM_USERS_FILE, []);
    const uIdx = localUsers.findIndex((u) => u.id === employeeId);
    if (uIdx !== -1) {
      localUsers[uIdx] = {
        ...localUsers[uIdx],
        shiftName: db.agreements[employeeId].shift_name,
        shiftStart: nextStart,
        shiftEnd: nextEnd,
        shiftHours: nextShiftHrs,
        monthlySalary: nextSalary,
        updatedAt: new Date().toISOString()
      };
      writeJson(CRM_USERS_FILE, localUsers);
    }

    return res.json({
      success: true,
      agreement: db.agreements[employeeId],
      message: 'Shift timing and salary agreement updated and synced.'
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/hr/payroll/runs', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller || (!caller.isSuperAdmin && !caller.isGlobal && !caller.isDeptHead)) {
      return res.status(403).json({ success: false, message: 'Super Admin or Manager access required.' });
    }
    const db = readPayrollDb();
    const runs = [...db.runs].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    return res.json({ success: true, runs });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/hr/payroll/runs/:id', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller || (!caller.isSuperAdmin && !caller.isGlobal && !caller.isDeptHead)) {
      return res.status(403).json({ success: false, message: 'Super Admin or Manager access required.' });
    }
    const db = readPayrollDb();
    const run = db.runs.find((r) => r.id === req.params.id);
    if (!run) {
      return res.status(404).json({ success: false, message: 'Payroll run not found.' });
    }
    return res.json({ success: true, run });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

const parseTimeToDate = (dateStr, timeStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = String(timeStr || '10:00').split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
};

const calculateEmployeePayrollRecord = (emp, agr, payPeriod, dates, attendanceLog, leavesLog, todayKey) => {
  const shiftStart = agr.shift_start;
  const shiftEnd = agr.shift_end;
  const shiftHours = agr.shift_hours;
  const shiftMinutes = Math.round(shiftHours * 60);

  let scheduledHours = 0;
  let totalWorkedMinutes = 0;
  let paidLeaveHours = 0;
  let unpaidLeaveHours = 0;
  let absenceHours = 0;
  const dailyBreakdown = [];

  for (const dateStr of dates) {
    const dt = new Date(`${dateStr}T00:00:00`);
    const isSunday = dt.getDay() === 0;

    const attEntry = attendanceLog.find(
      (a) =>
        (a.staffId === emp.id || (emp.email && a.email?.toLowerCase() === emp.email.toLowerCase())) &&
        a.date === dateStr
    );

    const leaveEntry = leavesLog.find(
      (l) =>
        (l.staffId === emp.id || (emp.email && l.email?.toLowerCase() === emp.email.toLowerCase())) &&
        l.status === 'Approved' &&
        l.startDate <= dateStr &&
        l.endDate >= dateStr
    );

    if (isSunday && !attEntry) {
      dailyBreakdown.push({
        date: dateStr,
        shift_start: shiftStart,
        shift_end: shiftEnd,
        login_time: null,
        logout_time: null,
        raw_worked_minutes: 0,
        unpaid_break_minutes: 0,
        leave_type: 'None',
        leave_status: '-',
        payable_minutes: 0,
        status: 'Weekly Off'
      });
      continue;
    }

    if (!isSunday) {
      scheduledHours += shiftHours;
    }

    if (attEntry && attEntry.loginTime) {
      const loginDt = new Date(attEntry.loginTime);
      let logoutDt = attEntry.logoutTime ? new Date(attEntry.logoutTime) : null;
      const shiftEndDt = parseTimeToDate(dateStr, shiftEnd);
      if (shiftEndDt <= parseTimeToDate(dateStr, shiftStart)) {
        shiftEndDt.setDate(shiftEndDt.getDate() + 1);
      }

      if (!logoutDt || Number.isNaN(logoutDt.getTime())) {
        if (dateStr === todayKey) {
          logoutDt = new Date(Math.min(Date.now(), shiftEndDt.getTime()));
        } else {
          logoutDt = shiftEndDt;
        }
      }

      const rawMinutes = Math.max(0, Math.round((logoutDt.getTime() - loginDt.getTime()) / 60000));
      const payableMinutes = Math.min(rawMinutes, shiftMinutes);
      const attStatus = computeAttendanceStatus(attEntry.loginTime, shiftStart);

      totalWorkedMinutes += payableMinutes;
      dailyBreakdown.push({
        date: dateStr,
        shift_start: shiftStart,
        shift_end: shiftEnd,
        login_time: attEntry.loginTime,
        logout_time: attEntry.logoutTime || logoutDt.toISOString(),
        raw_worked_minutes: rawMinutes,
        unpaid_break_minutes: 0,
        leave_type: 'None',
        leave_status: '-',
        payable_minutes: payableMinutes,
        status: attStatus === 'Late' ? 'Present (Late)' : 'Present'
      });
    } else if (leaveEntry) {
      const isUnpaid = (leaveEntry.leaveType || '').toLowerCase().includes('unpaid') || (leaveEntry.leaveType || '').toLowerCase().includes('lop');
      if (isUnpaid) {
        unpaidLeaveHours += shiftHours;
        dailyBreakdown.push({
          date: dateStr,
          shift_start: shiftStart,
          shift_end: shiftEnd,
          login_time: null,
          logout_time: null,
          raw_worked_minutes: 0,
          unpaid_break_minutes: 0,
          leave_type: leaveEntry.leaveType || 'Unpaid Leave',
          leave_status: 'Approved',
          payable_minutes: 0,
          status: 'Unpaid Leave'
        });
      } else {
        paidLeaveHours += shiftHours;
        dailyBreakdown.push({
          date: dateStr,
          shift_start: shiftStart,
          shift_end: shiftEnd,
          login_time: null,
          logout_time: null,
          raw_worked_minutes: 0,
          unpaid_break_minutes: 0,
          leave_type: leaveEntry.leaveType || 'Paid Leave',
          leave_status: 'Approved',
          payable_minutes: shiftMinutes,
          status: 'Paid Leave'
        });
      }
    } else if (!isSunday) {
      absenceHours += shiftHours;
      dailyBreakdown.push({
        date: dateStr,
        shift_start: shiftStart,
        shift_end: shiftEnd,
        login_time: null,
        logout_time: null,
        raw_worked_minutes: 0,
        unpaid_break_minutes: 0,
        leave_type: 'None',
        leave_status: '-',
        payable_minutes: 0,
        status: 'Absence'
      });
    }
  }

  const workedHours = round2(totalWorkedMinutes / 60);
  const regularPayableHours = round2(workedHours + paidLeaveHours);
  const denominatorHours = agr.standard_monthly_scheduled_hours || scheduledHours || 160;
  const hourlyRate = agr.monthly_base_salary / denominatorHours;
  const earnedRegular = round2(
    agr.agreement_type === 'HOURLY'
      ? regularPayableHours * hourlyRate
      : Math.min(agr.monthly_base_salary, regularPayableHours * hourlyRate)
  );

  const fmtHoursMin = (mins) => {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
  };

  const enrichedBreakdown = dailyBreakdown.map((d) => ({
    ...d,
    raw_worked_hm: fmtHoursMin(d.raw_worked_minutes),
    payable_hm: fmtHoursMin(d.payable_minutes),
    daily_pay: round2(((Number(d.payable_minutes) || 0) / 60) * hourlyRate)
  }));

  return {
    id: `rec_${payPeriod}_${emp.id}`,
    employee_id: emp.id,
    employee_name: agr.employee_name,
    email: agr.email,
    department: agr.department,
    role: agr.role,
    shift_name: agr.shift_name,
    shift_start: shiftStart,
    shift_end: shiftEnd,
    shift_hours: shiftHours,
    hourly_rate: round2(hourlyRate),
    monthly_base_salary: agr.monthly_base_salary,
    scheduled_hours: round2(scheduledHours || denominatorHours),
    worked_hours: workedHours,
    paid_leave_hours: round2(paidLeaveHours),
    unpaid_leave_hours: round2(unpaidLeaveHours),
    confirmed_absence_hours: round2(absenceHours),
    regular_payable_hours: regularPayableHours,
    earned_regular_salary: earnedRegular,
    net_payable: earnedRegular,
    has_unresolved_exceptions: false,
    daily_breakdown: enrichedBreakdown
  };
};

app.post('/api/hr/payroll/runs/generate', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller || (!caller.isSuperAdmin && !caller.isGlobal)) {
      return res.status(403).json({ success: false, message: 'Super Admin access required.' });
    }

    const { payPeriod, cutoffDate } = req.body || {};
    if (!payPeriod || !/^\d{4}-\d{2}$/.test(payPeriod)) {
      return res.status(400).json({ success: false, message: 'Valid payPeriod (YYYY-MM) is required.' });
    }

    const db = readPayrollDb();
    const existingIdx = db.runs.findIndex((r) => r.pay_period === payPeriod);
    if (existingIdx !== -1 && db.runs[existingIdx].status === 'PUBLISHED') {
      return res.status(400).json({
        success: false,
        message: `Payroll for ${payPeriod} is already PUBLISHED.`
      });
    }

    const [yearStr, monthStr] = payPeriod.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const daysInMonth = new Date(year, month, 0).getDate();
    const effectiveCutoff = cutoffDate || `${payPeriod}-${String(Math.min(28, daysInMonth)).padStart(2, '0')}`;
    const cutoffDay = Math.min(daysInMonth, parseInt(effectiveCutoff.split('-')[2] || String(daysInMonth), 10));

    const roster = await fetchEmployeeRoster();
    const attendanceLog = readJson(ATTENDANCE_FILE, []);
    const leavesLog = readJson(LEAVES_FILE, []);
    const todayKey = toLocalDateKey();

    // Build list of calendar dates in period up to cutoff
    const dates = [];
    for (let day = 1; day <= cutoffDay; day++) {
      dates.push(`${payPeriod}-${String(day).padStart(2, '0')}`);
    }

    const records = [];
    const deptMap = {};

    for (const emp of roster) {
      const agr = buildEmployeeAgreement(emp, db.agreements);
      const rec = calculateEmployeePayrollRecord(emp, agr, payPeriod, dates, attendanceLog, leavesLog, todayKey);
      records.push(rec);

      const dept = rec.department || 'General';
      if (!deptMap[dept]) {
        deptMap[dept] = {
          department: dept,
          staffCount: 0,
          workedHours: 0,
          paidLeaveHours: 0,
          unpaidLeaveHours: 0,
          absenceHours: 0,
          unresolvedCount: 0,
          netPayable: 0
        };
      }
      deptMap[dept].staffCount += 1;
      deptMap[dept].workedHours = round2(deptMap[dept].workedHours + rec.worked_hours);
      deptMap[dept].paidLeaveHours = round2(deptMap[dept].paidLeaveHours + rec.paid_leave_hours);
      deptMap[dept].unpaidLeaveHours = round2(deptMap[dept].unpaidLeaveHours + rec.unpaid_leave_hours);
      deptMap[dept].absenceHours = round2(deptMap[dept].absenceHours + rec.confirmed_absence_hours);
      deptMap[dept].netPayable = round2(deptMap[dept].netPayable + rec.net_payable);
    }

    const runId = existingIdx !== -1 ? db.runs[existingIdx].id : `run_${payPeriod}_${Date.now()}`;
    const runObj = {
      id: runId,
      pay_period: payPeriod,
      cutoff_date: effectiveCutoff,
      status: 'DRAFT',
      payment_status: 'PENDING',
      is_stale: false,
      total_employees: records.length,
      total_scheduled_hours: round2(records.reduce((s, r) => s + r.scheduled_hours, 0)),
      total_worked_hours: round2(records.reduce((s, r) => s + r.worked_hours, 0)),
      total_paid_leave_hours: round2(records.reduce((s, r) => s + r.paid_leave_hours, 0)),
      total_unpaid_leave_hours: round2(records.reduce((s, r) => s + r.unpaid_leave_hours, 0)),
      total_absence_hours: round2(records.reduce((s, r) => s + r.confirmed_absence_hours, 0)),
      total_net_payable: round2(records.reduce((s, r) => s + r.net_payable, 0)),
      departments: Object.values(deptMap),
      records,
      generated_by: caller.name || 'Super Administrator',
      created_at: existingIdx !== -1 ? db.runs[existingIdx].created_at : new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    if (existingIdx !== -1) {
      db.runs[existingIdx] = runObj;
    } else {
      db.runs.unshift(runObj);
    }
    writePayrollDb(db);

    return res.json({
      success: true,
      run: runObj,
      message: `Payroll calculated for ${payPeriod} using attendance & shift hours.`
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/hr/payroll/runs/:id/review', async (req, res) => {
  try {
    const db = readPayrollDb();
    const idx = db.runs.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'Payroll run not found.' });
    db.runs[idx].status = 'READY_FOR_APPROVAL';
    db.runs[idx].updated_at = new Date().toISOString();
    writePayrollDb(db);
    return res.json({ success: true, run: db.runs[idx] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/hr/payroll/runs/:id/publish', async (req, res) => {
  try {
    const db = readPayrollDb();
    const idx = db.runs.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'Payroll run not found.' });
    db.runs[idx].status = 'PUBLISHED';
    db.runs[idx].published_at = new Date().toISOString();
    db.runs[idx].updated_at = new Date().toISOString();
    writePayrollDb(db);
    return res.json({ success: true, run: db.runs[idx] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/hr/payroll/runs/:id/payment-status', async (req, res) => {
  try {
    const db = readPayrollDb();
    const idx = db.runs.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'Payroll run not found.' });
    db.runs[idx].payment_status = req.body?.paymentStatus || 'PAID';
    db.runs[idx].updated_at = new Date().toISOString();
    writePayrollDb(db);
    return res.json({ success: true, run: db.runs[idx] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/hr/payroll/runs/:id/export', async (req, res) => {
  try {
    const db = readPayrollDb();
    const run = db.runs.find((r) => r.id === req.params.id);
    if (!run) return res.status(404).send('Payroll run not found');

    const header = ['Employee ID', 'Name', 'Department', 'Role', 'Shift', 'Base Salary', 'Scheduled Hrs', 'Worked Hrs', 'Paid Leave Hrs', 'Unpaid Leave Hrs', 'Absence Hrs', 'Payable Hrs', 'Net Payable (INR)'].join(',');
    const rows = (run.records || []).map((r) =>
      [
        r.employee_id,
        `"${(r.employee_name || '').replace(/"/g, '""')}"`,
        `"${(r.department || '').replace(/"/g, '""')}"`,
        `"${(r.role || '').replace(/"/g, '""')}"`,
        `"${r.shift_start}-${r.shift_end}"`,
        r.monthly_base_salary,
        r.scheduled_hours,
        r.worked_hours,
        r.paid_leave_hours,
        r.unpaid_leave_hours,
        r.confirmed_absence_hours,
        r.regular_payable_hours,
        r.net_payable
      ].join(',')
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=payroll_register_${run.pay_period}.csv`);
    return res.send([header, ...rows].join('\n'));
  } catch (err) {
    return res.status(500).send(err.message);
  }
});

app.get('/api/hr/payroll/payslip/:employeeId', async (req, res) => {
  try {
    const caller = await resolveCaller(req);
    if (!caller || (!caller.isSuperAdmin && !caller.isGlobal && !caller.isDeptHead)) {
      return res.status(403).json({ success: false, message: 'Super Admin or Manager access required.' });
    }

    const { employeeId } = req.params;
    const now = new Date();
    const defaultPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const payPeriod = /^\d{4}-\d{2}$/.test(req.query.period || '') ? req.query.period : defaultPeriod;

    const db = readPayrollDb();
    const savedRun = db.runs.find((r) => r.pay_period === payPeriod);
    const savedRec = savedRun?.records?.find((r) => r.employee_id === employeeId);

    if (savedRec) {
      return res.json({
        success: true,
        payslip: {
          ...savedRec,
          pay_period: payPeriod,
          run_status: savedRun.status,
          payment_status: savedRun.payment_status,
          generated_at: new Date().toISOString()
        }
      });
    }

    const roster = await fetchEmployeeRoster();
    const emp = roster.find((e) => e.id === employeeId);
    if (!emp) {
      return res.status(404).json({ success: false, message: 'Employee not found.' });
    }

    const [yearStr, monthStr] = payPeriod.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const daysInMonth = new Date(year, month, 0).getDate();
    const dates = [];
    for (let day = 1; day <= daysInMonth; day++) {
      dates.push(`${payPeriod}-${String(day).padStart(2, '0')}`);
    }

    const agr = buildEmployeeAgreement(emp, db.agreements);
    const attendanceLog = readJson(ATTENDANCE_FILE, []);
    const leavesLog = readJson(LEAVES_FILE, []);
    const rec = calculateEmployeePayrollRecord(emp, agr, payPeriod, dates, attendanceLog, leavesLog, toLocalDateKey());

    return res.json({
      success: true,
      payslip: {
        ...rec,
        pay_period: payPeriod,
        run_status: 'CALCULATED',
        payment_status: 'PENDING',
        generated_at: new Date().toISOString()
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`✅ Standalone HR Attendance & Leave Backend running on http://localhost:${PORT}`);
});

import React, { useState, useEffect, useMemo } from 'react';
import {
  UserPlus, Eye, EyeOff, Edit, Trash2, X, Search,
  Briefcase, Mail, Phone, RefreshCw, Clock, Bell, Users, Building
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiRequest } from '../../services/api.js';
import { payrollApi } from '../../services/payrollApi.js';
import { SEED_CRM_ROLES, SEED_CRM_STAFF, SEED_CRM_DESIGNATIONS } from '../../data/crmSeedData.js';

const ROLE_BADGE_STYLES = {
  'CRM Operations & Administration': 'bg-slate-100 text-slate-700',
  'Customer Support': 'bg-sky-50 text-sky-700',
  'Service Operations': 'bg-emerald-50 text-emerald-700',
  'Finance & Accounts': 'bg-amber-50 text-amber-700',
  'Provider Relations': 'bg-violet-50 text-violet-700',
  'Marketing & Growth': 'bg-pink-50 text-pink-700'
};

const SuperAdminEmployeesView = ({ mode = 'employees' }) => {
  const [staffList, setStaffList] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('joshpetshub_crm_staff') || 'null');
      return Array.isArray(cached) && cached.length > 0 ? cached : SEED_CRM_STAFF;
    } catch (_) {
      return SEED_CRM_STAFF;
    }
  });
  const filterActiveRoles = (list = []) =>
    (Array.isArray(list) ? list : []).filter(
      (r) =>
        r &&
        r.id &&
        String(r.status || '').toLowerCase() !== 'deprecated' &&
        !String(r.id).startsWith('desig_deprec_') &&
        r.id !== 'desig_support_team_lead'
    );

  const [rolesList, setRolesList] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('joshpetshub_crm_roles') || 'null');
      const raw = Array.isArray(cached) && cached.length > 0 ? cached : [...SEED_CRM_ROLES, ...SEED_CRM_DESIGNATIONS];
      return filterActiveRoles(raw);
    } catch (_) {
      return filterActiveRoles([...SEED_CRM_ROLES, ...SEED_CRM_DESIGNATIONS]);
    }
  });
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Add / Edit Employee Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [roleId, setRoleId] = useState('');
  const [department, setDepartment] = useState('');
  const [shiftName, setShiftName] = useState('General Shift');
  const [shiftStart, setShiftStart] = useState('10:00');
  const [shiftEnd, setShiftEnd] = useState('19:00');
  const [monthlySalary, setMonthlySalary] = useState('30000');

  // Bulk / Department Shift & Schedule Manager Modal State
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [shiftScope, setShiftScope] = useState('all'); // 'all' | 'department'
  const [targetDepartment, setTargetDepartment] = useState('');
  const [bulkShiftName, setBulkShiftName] = useState('General Shift');
  const [bulkShiftStart, setBulkShiftStart] = useState('10:00');
  const [bulkShiftEnd, setBulkShiftEnd] = useState('19:00');
  const [bulkBreakMinutes, setBulkBreakMinutes] = useState('60');
  const [bulkGraceMinutes, setBulkGraceMinutes] = useState('15');
  const [bulkEffectiveFrom, setBulkEffectiveFrom] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [bulkShiftNote, setBulkShiftNote] = useState('');
  const [savingShift, setSavingShift] = useState(false);

  const uniqueDepartments = useMemo(() => {
    const set = new Set([
      'CRM Operations & Administration',
      'Customer Support',
      'Service Operations',
      'Finance & Accounts',
      'Provider Relations',
      'Marketing & Growth',
      'Technical Support',
      'E-Commerce Operations'
    ]);
    SEED_CRM_ROLES.forEach((r) => {
      if (r.department) set.add(r.department);
    });
    SEED_CRM_DESIGNATIONS.forEach((d) => {
      if (d.department) set.add(d.department);
    });
    SEED_CRM_STAFF.forEach((s) => {
      if (s.department) set.add(s.department);
    });
    staffList.forEach((s) => {
      if (s.department) set.add(s.department);
    });
    rolesList.forEach((r) => {
      if (r.department) set.add(r.department);
    });
    return Array.from(set).sort();
  }, [staffList, rolesList]);

  const handleOpenShiftModal = () => {
    setShiftScope('all');
    setTargetDepartment(uniqueDepartments[0] || 'Marketing & Growth');
    setBulkShiftName('General Shift');
    setBulkShiftStart('10:00');
    setBulkShiftEnd('19:00');
    setBulkBreakMinutes('60');
    setBulkGraceMinutes('15');
    setBulkEffectiveFrom(new Date().toLocaleDateString('en-CA'));
    setBulkShiftNote('');
    setShowShiftModal(true);
  };

  const handleSaveShiftSchedule = async (e) => {
    e.preventDefault();
    if (!bulkShiftStart || !bulkShiftEnd) {
      toast.error('Shift Start and Shift End are required.');
      return;
    }
    if (shiftScope === 'department' && !targetDepartment) {
      toast.error('Please select a target department.');
      return;
    }

    setSavingShift(true);
    try {
      const headers = getReqHeaders();
      const res = await apiRequest('/crm/admin/shift-schedule', {
        ...headers,
        method: 'POST',
        body: JSON.stringify({
          scope: shiftScope,
          department: shiftScope === 'department' ? targetDepartment : '',
          shiftName: bulkShiftName,
          shiftStart: bulkShiftStart,
          shiftEnd: bulkShiftEnd,
          breakMinutes: Number(bulkBreakMinutes) || 0,
          graceMinutes: Number(bulkGraceMinutes) || 0,
          effectiveFrom: bulkEffectiveFrom,
          note: bulkShiftNote.trim()
        })
      });

      if (res?.success) {
        const affectedIds = Array.isArray(res.affectedIds) ? res.affectedIds : [];
        const shiftHours = res.shift?.shiftHours || 8;
        affectedIds.forEach((empId) => {
          payrollApi.updateAgreement(empId, {
            shift_name: bulkShiftName,
            shift_start: bulkShiftStart,
            shift_end: bulkShiftEnd,
            shift_hours: shiftHours,
            standard_monthly_scheduled_hours: Math.round(22 * shiftHours)
          }).catch(() => {});
        });

        toast.success(res.message || 'Shift schedule updated & notifications sent!');
        try {
          if (typeof BroadcastChannel !== 'undefined') {
            const ch = new BroadcastChannel('joshpetshub_shift_alerts');
            ch.postMessage({ ts: Date.now() });
            ch.close();
          }
          localStorage.setItem('joshpetshub_shift_ping', String(Date.now()));
        } catch (_) {}
        setShowShiftModal(false);
        loadData();
      } else {
        toast.error(res?.message || 'Failed to update shift schedule.');
      }
    } catch (err) {
      toast.error(err?.message || 'Error updating shift schedule.');
    } finally {
      setSavingShift(false);
    }
  };

  const getReqHeaders = () => {
    let token = '';
    try {
      const saTok = localStorage.getItem('joshpetshub_token');
      const saUser = JSON.parse(localStorage.getItem('joshpetshub_user') || 'null');
      const crmTok = localStorage.getItem('joshpetshub_crm_token');
      const crmUser = JSON.parse(localStorage.getItem('joshpetshub_crm_user') || 'null');
      const crmIsSuper = crmUser && (crmUser.roleId === 'crm_role_superadmin' || crmUser.email === 'superadmin@joshpetshub.com');
      if (saTok && saUser?.role === 'SUPERADMIN') {
        token = saTok;
      } else if (crmTok && crmIsSuper) {
        token = crmTok;
      } else {
        token = saTok || crmTok || 'demo-superadmin-token';
      }
    } catch (_) {
      token = localStorage.getItem('joshpetshub_token') || localStorage.getItem('joshpetshub_crm_token') || 'demo-superadmin-token';
    }
    return {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      }
    };
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const headers = getReqHeaders();
      const [staffRes, rolesRes] = await Promise.all([
        apiRequest('/crm/admin/staff', headers).catch(() => null),
        apiRequest('/crm/admin/roles', headers).catch(() => null)
      ]);
      if (staffRes?.success && Array.isArray(staffRes.staff)) {
        setStaffList(staffRes.staff);
        try { localStorage.setItem('joshpetshub_crm_staff', JSON.stringify(staffRes.staff)); } catch (_) {}
      }
      if (rolesRes?.success && Array.isArray(rolesRes.roles)) {
        const cleanRoles = filterActiveRoles(rolesRes.roles);
        setRolesList(cleanRoles);
        try { localStorage.setItem('joshpetshub_crm_roles', JSON.stringify(cleanRoles)); } catch (_) {}
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Group roles by department for the <select> optgroup dropdown
  const groupedRoles = useMemo(() => {
    const groups = {};
    const seenIds = new Set();
    filterActiveRoles(rolesList).forEach((r) => {
      if (seenIds.has(r.id)) return;
      seenIds.add(r.id);
      const dept = r.department || 'General Operations';
      if (!groups[dept]) groups[dept] = [];
      groups[dept].push(r);
    });
    return groups;
  }, [rolesList]);

  const handleOpenAdd = () => {
    setEditingId(null);
    setFullName('');
    setEmail('');
    setPassword('');
    setPhone('');
    const defaultRole = rolesList[0] || null;
    setRoleId(defaultRole?.id || '');
    setDepartment('');
    setShiftName('General Shift');
    setShiftStart('10:00');
    setShiftEnd('19:00');
    setMonthlySalary('30000');
    setShowPassword(false);
    setShowModal(true);
  };

  const handleOpenEdit = (emp) => {
    setEditingId(emp.id);
    setFullName(emp.name || emp.fullName || '');
    setEmail(emp.email || '');
    setPassword(emp.password || '');
    setPhone(emp.phone || '');
    const matchedByName = emp.roleName
      ? rolesList.find((r) => (r.name || '').toLowerCase() === emp.roleName.toLowerCase())
      : null;
    const matchedByDesig = emp.designationId
      ? rolesList.find((r) => r.id === emp.designationId)
      : null;
    const resolvedRoleId = matchedByDesig?.id || matchedByName?.id || emp.roleId || emp.role_id || rolesList[0]?.id || '';
    setRoleId(resolvedRoleId);
    setDepartment(emp.department || matchedByDesig?.department || matchedByName?.department || '');
    setShiftName(emp.shiftName || 'General Shift');
    setShiftStart(emp.shiftStart || '10:00');
    setShiftEnd(emp.shiftEnd || '19:00');
    setMonthlySalary(String(emp.monthlySalary || 30000));
    setShowPassword(false);
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !roleId) {
      toast.error('Full Name, Email, and Role are required.');
      return;
    }
    if (!editingId && !password.trim()) {
      toast.error('Password is required for new employees.');
      return;
    }

    const selectedRoleObj = rolesList.find((r) => r.id === roleId);
    const resolvedDept = department.trim() || selectedRoleObj?.department || 'CRM Operations & Administration';

    const calcShiftHours = () => {
      const [sh, sm] = String(shiftStart || '10:00').split(':').map(Number);
      const [eh, em] = String(shiftEnd || '19:00').split(':').map(Number);
      if (Number.isNaN(sh) || Number.isNaN(eh)) return 8;
      let diffMins = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
      if (diffMins <= 0) diffMins += 24 * 60;
      return Number((diffMins / 60).toFixed(2));
    };

    const parsedShiftHours = calcShiftHours();
    const parsedSalary = Number(monthlySalary) > 0 ? Number(monthlySalary) : 30000;

    setSaving(true);
    const payload = {
      name: fullName.trim(),
      email: email.trim().toLowerCase(),
      password: password.trim(),
      phone: phone.trim(),
      roleId,
      department: resolvedDept,
      shiftName: shiftName.trim() || 'General Shift',
      shiftStart: shiftStart || '10:00',
      shiftEnd: shiftEnd || '19:00',
      shiftHours: parsedShiftHours,
      monthlySalary: parsedSalary,
      isActive: true
    };

    try {
      const headers = getReqHeaders();
      if (editingId) {
        const res = await apiRequest(`/crm/admin/staff/${editingId}`, {
          ...headers,
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        if (res?.success) {
          payrollApi.updateAgreement(editingId, {
            monthly_base_salary: parsedSalary,
            shift_name: payload.shiftName,
            shift_start: payload.shiftStart,
            shift_end: payload.shiftEnd,
            shift_hours: parsedShiftHours,
            standard_monthly_scheduled_hours: Math.round(22 * parsedShiftHours)
          }).catch(() => {});
          toast.success(`Employee "${payload.name}" updated.`);
          try {
            if (typeof BroadcastChannel !== 'undefined') {
              const ch = new BroadcastChannel('joshpetshub_shift_alerts');
              ch.postMessage({ ts: Date.now() });
              ch.close();
            }
            localStorage.setItem('joshpetshub_shift_ping', String(Date.now()));
          } catch (_) {}
          setShowModal(false);
          loadData();
        } else {
          toast.error(res?.message || 'Failed to update employee.');
        }
      } else {
        const res = await apiRequest('/crm/admin/staff', {
          ...headers,
          method: 'POST',
          body: JSON.stringify(payload)
        });
        if (res?.success) {
          if (res.staff?.id) {
            payrollApi.updateAgreement(res.staff.id, {
              monthly_base_salary: parsedSalary,
              shift_name: payload.shiftName,
              shift_start: payload.shiftStart,
              shift_end: payload.shiftEnd,
              shift_hours: parsedShiftHours,
              standard_monthly_scheduled_hours: Math.round(22 * parsedShiftHours)
            }).catch(() => {});
          }
          toast.success(`Employee "${payload.name}" created! They can now log in at /crm.`);
          setShowModal(false);
          loadData();
        } else {
          toast.error(res?.message || 'Failed to create employee.');
        }
      }
    } catch (err) {
      toast.error(err?.message || 'Error saving employee.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (emp) => {
    if (!window.confirm(`Remove employee "${emp.name || emp.fullName}" (${emp.email})?`)) return;
    try {
      const headers = getReqHeaders();
      const res = await apiRequest(`/crm/admin/staff/${emp.id}`, {
        ...headers,
        method: 'DELETE'
      });
      if (res?.success) {
        toast.success('Employee removed.');
        setStaffList((prev) => {
          const next = prev.filter((s) => s.id !== emp.id);
          try { localStorage.setItem('joshpetshub_crm_staff', JSON.stringify(next)); } catch (_) {}
          return next;
        });
      } else {
        toast.error(res?.message || 'Could not remove employee.');
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to remove employee.');
    }
  };

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return staffList;
    return staffList.filter(
      (s) =>
        (s.name || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.roleName || '').toLowerCase().includes(q) ||
        (s.department || '').toLowerCase().includes(q)
    );
  }, [staffList, searchQuery]);

  const getRoleBadgeClass = (dept) =>
    ROLE_BADGE_STYLES[dept] || 'bg-gray-100 text-gray-700';

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {mode === 'directory' ? (
        /* EMPLOYEE DIRECTORY CARD GRID */
        <div className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-[#0F2E23]">Employee Directory</h2>
            <p className="text-sm text-gray-500 mt-1">
              View all internal CRM users, their roles, and contact information.
            </p>
          </div>

          <div className="relative max-w-md">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search employees by name, email, role or department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
            />
          </div>

          {filteredEmployees.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-sm text-gray-500">
              No employees found matching your search.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredEmployees.map((emp) => {
                const displayName = emp.name || emp.fullName || 'Employee';
                const initial = displayName.charAt(0).toUpperCase();
                return (
                  <div
                    key={emp.id}
                    className="bg-white rounded-2xl border border-gray-200/80 shadow-xs p-6 flex flex-col items-center text-center hover:shadow-md transition-shadow"
                  >
                    <div className="w-16 h-16 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-xl font-bold mb-3">
                      {initial}
                    </div>
                    <h3 className="text-base font-bold text-gray-900">{displayName}</h3>
                    <span
                      className={`mt-1.5 inline-block px-3 py-0.5 rounded-full text-[11px] font-semibold ${getRoleBadgeClass(emp.department)}`}
                    >
                      {emp.roleName || 'CRM Staff'}
                    </span>

                    <div className="w-full border-t border-gray-100 mt-4 pt-4 space-y-2 text-left text-xs text-gray-600">
                      <div className="flex items-center gap-2.5">
                        <Briefcase size={14} className="text-gray-400 shrink-0" />
                        <span className="truncate">{emp.department || emp.roleName || 'Operations'}</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Mail size={14} className="text-gray-400 shrink-0" />
                        <span className="truncate">{emp.email}</span>
                      </div>
                      {emp.phone && (
                        <div className="flex items-center gap-2.5">
                          <Phone size={14} className="text-gray-400 shrink-0" />
                          <span>{emp.phone}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* EMPLOYEES TABLE VIEW */
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-bold text-[#0F2E23]">Employees</h2>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search employees..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-primary"
                />
              </div>
              <button
                type="button"
                onClick={handleOpenShiftModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-[#0F2E23] border border-emerald-200 text-xs font-bold shadow-2xs transition cursor-pointer"
              >
                <Clock size={14} />
                Shift &amp; Schedule
              </button>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold shadow-sm transition cursor-pointer"
              >
                <UserPlus size={14} />
                Add Employee
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-200 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                    <th className="py-3.5 px-5">NAME</th>
                    <th className="py-3.5 px-5">EMAIL</th>
                    <th className="py-3.5 px-5">ROLE</th>
                    <th className="py-3.5 px-5">SHIFT TIMING</th>
                    <th className="py-3.5 px-5">SALARY / MO</th>
                    <th className="py-3.5 px-5">STATUS</th>
                    <th className="py-3.5 px-5 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {loading && staffList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-gray-400 text-xs">
                        <RefreshCw size={18} className="animate-spin inline mr-2" />
                        Loading employees...
                      </td>
                    </tr>
                  ) : filteredEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-gray-400 text-xs">
                        No employees found. Click "+ Add Employee" to create a CRM login.
                      </td>
                    </tr>
                  ) : (
                    filteredEmployees.map((emp) => {
                      const displayName = emp.name || emp.fullName || 'Employee';
                      const isActive = emp.isActive !== false;
                      return (
                        <tr key={emp.id} className="hover:bg-gray-50/60 transition-colors">
                          <td className="py-4 px-5">
                            <div>
                              <p className="font-semibold text-gray-900 leading-tight">{displayName}</p>
                              {emp.phone && (
                                <p className="text-[11px] text-gray-400 mt-0.5 whitespace-nowrap">{emp.phone}</p>
                              )}
                            </div>
                          </td>
                          <td className="py-4 px-5 text-gray-600 text-xs">{emp.email}</td>
                          <td className="py-4 px-5">
                            <span
                              className={`inline-block px-3 py-1 rounded-full text-[11px] font-semibold ${getRoleBadgeClass(emp.department)}`}
                            >
                              {emp.roleName || 'CRM Staff'}
                            </span>
                          </td>
                          <td className="py-4 px-5">
                            <div className="text-xs font-semibold text-gray-800">
                              {emp.shiftStart || '10:00'} – {emp.shiftEnd || '19:00'}
                            </div>
                            <div className="text-[11px] text-gray-400">
                              {emp.shiftName || 'General Shift'} ({emp.shiftHours || 9}h)
                            </div>
                          </td>
                          <td className="py-4 px-5 font-bold text-gray-900 text-xs">
                            ₹ {Number(emp.monthlySalary || 30000).toLocaleString('en-IN')}
                          </td>
                          <td className="py-4 px-5">
                            <span
                              className={`inline-block px-3 py-1 rounded-full text-[11px] font-semibold ${
                                isActive
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-4 px-5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(emp)}
                                title="Edit Employee"
                                className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                              >
                                <Edit size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(emp)}
                                title="Delete Employee"
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition cursor-pointer"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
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
      )}

      {/* ADD / EDIT EMPLOYEE MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
              <h3 className="text-lg font-bold text-gray-900">
                {editingId ? 'Edit Employee' : 'Add Employee'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0">
              <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <input
                      type="text"
                      required
                      placeholder="Full Name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-full text-xs sm:text-sm focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                  <div>
                    <input
                      type="tel"
                      placeholder="Phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-full text-xs sm:text-sm focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                </div>

                <div>
                  <input
                    type="email"
                    required
                    placeholder="Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-full text-xs sm:text-sm focus:outline-none focus:border-[#0F172A]"
                  />
                </div>

                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required={!editingId}
                    placeholder={editingId ? 'Password (leave unchanged or enter new)' : 'Password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-4 pr-10 py-2 border border-gray-300 rounded-full text-xs sm:text-sm focus:outline-none focus:border-[#0F172A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <select
                      required
                      value={roleId}
                      onChange={(e) => {
                        const nextRoleId = e.target.value;
                        setRoleId(nextRoleId);
                        const nextRoleObj = rolesList.find((r) => r.id === nextRoleId);
                        if (nextRoleObj?.department) {
                          setDepartment(nextRoleObj.department);
                        }
                      }}
                      className="w-full px-3.5 py-2 border border-gray-300 rounded-full text-xs sm:text-sm bg-white focus:outline-none focus:border-[#0F172A]"
                    >
                      {Object.entries(groupedRoles).map(([deptName, deptRoles]) => (
                        <optgroup key={deptName} label={deptName}>
                          {deptRoles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  <div>
                    <input
                      type="text"
                      placeholder="Department (optional)"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-full text-xs sm:text-sm focus:outline-none focus:border-[#0F172A]"
                    />
                  </div>
                </div>

                {/* Shift Timing & Monthly Salary */}
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      Shift Timing & Monthly Salary
                    </span>
                    <select
                      value={shiftName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setShiftName(val);
                        if (val === 'Morning Shift') { setShiftStart('09:00'); setShiftEnd('18:00'); }
                        else if (val === 'General Shift') { setShiftStart('10:00'); setShiftEnd('19:00'); }
                        else if (val === 'Afternoon Shift') { setShiftStart('13:00'); setShiftEnd('22:00'); }
                      }}
                      className="text-[11px] font-semibold bg-white border border-slate-300 rounded-lg px-2 py-1 text-slate-700"
                    >
                      <option value="General Shift">General Shift (10:00 - 19:00)</option>
                      <option value="Morning Shift">Morning Shift (09:00 - 18:00)</option>
                      <option value="Afternoon Shift">Afternoon Shift (13:00 - 22:00)</option>
                      <option value="Custom Shift">Custom Shift</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Shift Start
                      </label>
                      <input
                        type="time"
                        required
                        value={shiftStart}
                        onChange={(e) => setShiftStart(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-xl text-xs font-semibold bg-white focus:outline-none focus:border-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Shift End
                      </label>
                      <input
                        type="time"
                        required
                        value={shiftEnd}
                        onChange={(e) => setShiftEnd(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-xl text-xs font-semibold bg-white focus:outline-none focus:border-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Salary (₹/mo)
                      </label>
                      <input
                        type="number"
                        min="1000"
                        step="500"
                        required
                        placeholder="30000"
                        value={monthlySalary}
                        onChange={(e) => setMonthlySalary(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-xl text-xs font-bold bg-white focus:outline-none focus:border-[#0F172A]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 px-6 py-3.5 border-t border-gray-100 bg-gray-50/60 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-5 py-2 rounded-full border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2 rounded-full bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SHIFT & SCHEDULE MANAGER MODAL (ALL EMPLOYEES OR DEPARTMENT-WISE) */}
      {showShiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-[#0F2E23] text-white shrink-0">
              <div className="flex items-center gap-2.5">
                <Clock size={18} className="text-[#F3CE65]" />
                <div>
                  <h3 className="text-base font-bold text-white">Shift &amp; Schedule Manager</h3>
                  <p className="text-[11px] text-emerald-200">
                    Update shift timings &amp; broadcast browser notifications to staff
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowShiftModal(false)}
                className="p-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveShiftSchedule} className="flex flex-col flex-1 min-h-0">
              <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
                {/* Target Scope */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Target Audience *
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShiftScope('all')}
                      className={`p-3 rounded-2xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
                        shiftScope === 'all'
                          ? 'bg-emerald-50 border-[#0F2E23] text-[#0F2E23] ring-1 ring-[#0F2E23]'
                          : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <Users size={16} className="shrink-0" />
                      <div>
                        <div className="text-xs font-bold">All Employees</div>
                        <div className="text-[10px] opacity-75">Common notification</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShiftScope('department')}
                      className={`p-3 rounded-2xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
                        shiftScope === 'department'
                          ? 'bg-emerald-50 border-[#0F2E23] text-[#0F2E23] ring-1 ring-[#0F2E23]'
                          : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <Building size={16} className="shrink-0" />
                      <div>
                        <div className="text-xs font-bold">Department-Wise</div>
                        <div className="text-[10px] opacity-75">Specific department only</div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Department Selector (when department-wise) */}
                {shiftScope === 'department' && (
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                      Select Department *
                    </label>
                    <select
                      required
                      value={targetDepartment}
                      onChange={(e) => setTargetDepartment(e.target.value)}
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-xl text-xs font-bold text-slate-800 bg-white focus:outline-none focus:border-[#0F2E23]"
                    >
                      {uniqueDepartments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Shift Preset & Timings */}
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Shift Preset &amp; Timings
                    </span>
                    <select
                      value={bulkShiftName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBulkShiftName(val);
                        if (val === 'Morning Shift') { setBulkShiftStart('09:00'); setBulkShiftEnd('18:00'); }
                        else if (val === 'General Shift') { setBulkShiftStart('10:00'); setBulkShiftEnd('19:00'); }
                        else if (val === 'Afternoon Shift') { setBulkShiftStart('13:00'); setBulkShiftEnd('22:00'); }
                        else if (val === 'Night Shift') { setBulkShiftStart('21:00'); setBulkShiftEnd('06:00'); }
                      }}
                      className="text-[11px] font-semibold bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-700"
                    >
                      <option value="General Shift">General Shift (10:00 - 19:00)</option>
                      <option value="Morning Shift">Morning Shift (09:00 - 18:00)</option>
                      <option value="Afternoon Shift">Afternoon Shift (13:00 - 22:00)</option>
                      <option value="Night Shift">Night Shift (21:00 - 06:00)</option>
                      <option value="Custom Shift">Custom Shift</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Shift Start
                      </label>
                      <input
                        type="time"
                        required
                        value={bulkShiftStart}
                        onChange={(e) => setBulkShiftStart(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs font-semibold bg-white focus:outline-none focus:border-[#0F2E23]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Shift End
                      </label>
                      <input
                        type="time"
                        required
                        value={bulkShiftEnd}
                        onChange={(e) => setBulkShiftEnd(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs font-semibold bg-white focus:outline-none focus:border-[#0F2E23]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Break (mins)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="180"
                        value={bulkBreakMinutes}
                        onChange={(e) => setBulkBreakMinutes(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-xl text-xs font-semibold bg-white focus:outline-none focus:border-[#0F2E23]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Grace (mins)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="60"
                        value={bulkGraceMinutes}
                        onChange={(e) => setBulkGraceMinutes(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-xl text-xs font-semibold bg-white focus:outline-none focus:border-[#0F2E23]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Effective From
                      </label>
                      <input
                        type="date"
                        value={bulkEffectiveFrom}
                        onChange={(e) => setBulkEffectiveFrom(e.target.value)}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded-xl text-xs font-semibold bg-white focus:outline-none focus:border-[#0F2E23]"
                      />
                    </div>
                  </div>
                </div>

                {/* Custom Shift Notification Message */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Shift Change Note (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={bulkShiftNote}
                    onChange={(e) => setBulkShiftNote(e.target.value)}
                    placeholder="e.g. Updated winter shift schedule for all operations staff."
                    className="w-full px-3.5 py-2 border border-gray-300 rounded-xl text-xs focus:outline-none focus:border-[#0F2E23]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 px-6 py-3.5 border-t border-gray-100 bg-gray-50/60 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowShiftModal(false)}
                  className="px-5 py-2 rounded-full border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingShift}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#0F2E23] hover:bg-[#194636] text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
                >
                  <Bell size={13} />
                  {savingShift ? 'Updating & Notifying...' : 'Save & Notify Employees'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminEmployeesView;

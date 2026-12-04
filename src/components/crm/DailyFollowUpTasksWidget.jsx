import React, { useState, useEffect, useMemo } from 'react';
import {
  ListTodo, X, Plus, Trash2, CheckCircle2, Circle, AlertCircle,
  Clock, CheckSquare, Sparkles, Filter, ChevronDown, Users
} from 'lucide-react';
import toast from 'react-hot-toast';
import { hrApiRequest } from '../../services/hrApi.js';

// Comprehensive CRM Roles from the Josh Pets Hub Platform
const CRM_ROLES = [
  'Admin',
  'Customer Support Manager',
  'Customer Support Executive',
  'Email Support Executive',
  'Call Support Executive',
  'Service Operations Manager',
  'Service Operations Executive',
  'Service Operations Supervisor',
  'Service Quality Executive',
  'Finance Manager',
  'Accountant',
  'Payment Executive',
  'Refund Executive',
  'Payout Executive',
  'Provider Relations Manager',
  'Provider Onboarding Executive',
  'Provider Verification Executive',
  'Provider Support Executive',
  'Provider Relationship Executive',
  'Provider Subscription Executive',
  'Marketing Manager',
  'Digital Marketing Executive',
  'Quality & Compliance Manager',
  'Quality Assurance Executive',
  'Document Verification Executive',
  'Policy & Standards Executive',
  'E-commerce Manager',
  'Technical Support Manager',
  'Tech Lead',
  'Developer',
  'Tester',
  'HR',
  'HR Manager',
  'Recruiter',
  'Interviewer',
  'IT Admin',
  'Application Support',
  'Operations Coordinator',
  'CRM Executive'
];

const STORAGE_KEY = 'joshpetshub_daily_followup_tasks_v1';

const DailyFollowUpTasksWidget = ({
  isFullPage = false,
  crmToken = null,
  crmUser = null
}) => {
  const [isOpen, setIsOpen] = useState(isFullPage);
  const [tasks, setTasks] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (_) {}
    return [
      {
        id: 'task_demo_1',
        title: 'Review employee onboarding verification for new Application Support staff',
        priority: 'High Priority',
        assignedTo: 'Application Support',
        completed: false,
        status: 'Pending',
        createdAt: new Date().toISOString()
      },
      {
        id: 'task_demo_2',
        title: 'Run weekly database indexing check and verify CRM API response times',
        priority: 'Medium Priority',
        assignedTo: 'Developer',
        completed: false,
        status: 'Pending',
        createdAt: new Date().toISOString()
      },
      {
        id: 'task_demo_3',
        title: 'Check pending leave approvals and notify department heads',
        priority: 'Medium Priority',
        assignedTo: 'HR',
        completed: true,
        status: 'Completed',
        createdAt: new Date().toISOString()
      }
    ];
  });

  const [taskTitle, setTaskTitle] = useState('');
  const [priority, setPriority] = useState('Medium Priority');
  const [assignedTo, setAssignedTo] = useState('Assign to Self');
  const [activeFilter, setActiveFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'COMPLETED'
  const [submitting, setSubmitting] = useState(false);
  const [dynamicRoles, setDynamicRoles] = useState([]);
  const [availableStaff, setAvailableStaff] = useState([]);

  // Sync to local storage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (_) {}
  }, [tasks]);

  // Load backend tasks if available
  const loadTasksFromBackend = async () => {
    try {
      const res = await hrApiRequest('/tasks');
      if (res?.success && Array.isArray(res.tasks) && res.tasks.length > 0) {
        setTasks(res.tasks);
      }
    } catch (_) {
      // Fallback to local storage tasks
    }
  };

  // Load CRM roles dynamically from backend
  const loadCrmRoles = async () => {
    try {
      const res = await hrApiRequest('/roles');
      if (res?.success && Array.isArray(res.roles)) {
        setDynamicRoles(res.roles);
      }
    } catch (_) {}
  };

  // Load employee directory staff for assignees
  const loadStaffRoster = async () => {
    try {
      const res = await hrApiRequest('/attendance?date=' + new Date().toLocaleDateString('en-CA'));
      if (res?.roster && Array.isArray(res.roster)) {
        setAvailableStaff(res.roster.filter(s => s.name));
      }
    } catch (_) {}
  };

  useEffect(() => {
    loadTasksFromBackend();
    loadCrmRoles();
    loadStaffRoster();
  }, [crmToken]);

  // Combine static CRM roles + dynamic backend roles
  const allCrmRoles = useMemo(() => {
    const set = new Set(CRM_ROLES);
    dynamicRoles.forEach((r) => set.add(r));
    return Array.from(set);
  }, [dynamicRoles]);

  const pendingCount = useMemo(() => tasks.filter((t) => !t.completed).length, [tasks]);
  const completedCount = useMemo(() => tasks.filter((t) => t.completed).length, [tasks]);

  const filteredTasks = useMemo(() => {
    if (activeFilter === 'PENDING') return tasks.filter((t) => !t.completed);
    if (activeFilter === 'COMPLETED') return tasks.filter((t) => t.completed);
    return tasks;
  }, [tasks, activeFilter]);

  const handleAddTask = async (e) => {
    if (e) e.preventDefault();
    const text = taskTitle.trim();
    if (!text) {
      toast.error('Please enter what needs to be done.');
      return;
    }

    setSubmitting(true);
    const newTask = {
      id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: text,
      priority,
      assignedTo,
      completed: false,
      status: 'Pending',
      createdAt: new Date().toISOString()
    };

    setTasks((prev) => [newTask, ...prev]);
    setTaskTitle('');
    toast.success('Follow-up task added!');

    // Async sync with backend
    try {
      await hrApiRequest('/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTask)
      });
    } catch (_) {}

    setSubmitting(false);
  };

  const handleToggleTask = async (task) => {
    const nextCompleted = !task.completed;
    const nextStatus = nextCompleted ? 'Completed' : 'Pending';

    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, completed: nextCompleted, status: nextStatus } : t))
    );

    try {
      await hrApiRequest(`/tasks/${task.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: nextCompleted, status: nextStatus })
      });
    } catch (_) {}
  };

  const handleDeleteTask = async (id) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    toast.success('Task removed');

    try {
      await hrApiRequest(`/tasks/${id}`, { method: 'DELETE' });
    } catch (_) {}
  };

  const handleClearCompleted = async () => {
    if (!completedCount) return;
    setTasks((prev) => prev.filter((t) => !t.completed));
    toast.success('Cleared completed tasks');

    try {
      await hrApiRequest('/tasks/completed', { method: 'DELETE' });
    } catch (_) {}
  };

  // Helper for priority pill styling
  const getPriorityBadge = (p) => {
    const str = String(p || '').toLowerCase();
    if (str.includes('high') || str.includes('urgent')) {
      return 'bg-rose-50 text-rose-700 border-rose-200';
    }
    if (str.includes('medium')) {
      return 'bg-amber-50 text-amber-700 border-amber-200';
    }
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  };

  // =========================================================================
  // VIEW 1: FULL PAGE TAB VIEW (For SuperAdmin Dashboard)
  // =========================================================================
  if (isFullPage) {
    return (
      <div className="space-y-6 animate-in fade-in duration-200">
        {/* Gold & Gold Hero Banner */}
        <div className="bg-gradient-to-r from-[#B8860B] via-[#F3CE65] to-[#AA771C] rounded-3xl p-6 text-[#1E1402] shadow-sm border border-[#D4AF37]/40 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-3 py-0.5 rounded-full bg-[#1E1402]/15 text-[#1E1402] font-extrabold text-[11px] tracking-wide uppercase">
                CRM Executive Task Hub
              </span>
              <span className="text-[#1E1402]/80 text-xs font-medium">• Daily Operations &amp; Follow-ups</span>
            </div>
            <h2 className="text-2xl font-black text-[#1E1402] tracking-wide">Daily Follow-up Tasks</h2>
            <p className="text-xs text-[#1E1402]/85 mt-1 max-w-xl">
              Assign, track, and complete daily operational follow-ups across CRM roles and departments.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="bg-white/85 backdrop-blur-xs rounded-2xl px-4 py-2 border border-[#B8860B]/30 text-center shadow-2xs">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Pending</p>
              <p className="text-xl font-black text-amber-700">{pendingCount}</p>
            </div>
            <div className="bg-white/85 backdrop-blur-xs rounded-2xl px-4 py-2 border border-[#B8860B]/30 text-center shadow-2xs">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Completed</p>
              <p className="text-xl font-black text-emerald-700">{completedCount}</p>
            </div>
          </div>
        </div>

        {/* 4 Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center justify-between shadow-2xs">
            <div>
              <p className="text-xs font-semibold text-gray-500">Total Follow-ups</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{tasks.length}</p>
              <p className="text-[11px] text-amber-600 mt-1">Logged tasks</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
              <ListTodo size={18} />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center justify-between shadow-2xs">
            <div>
              <p className="text-xs font-semibold text-gray-500">Pending Tasks</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{pendingCount}</p>
              <p className="text-[11px] text-amber-600 mt-1">Needs action today</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock size={18} />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center justify-between shadow-2xs">
            <div>
              <p className="text-xs font-semibold text-gray-500">Completed</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{completedCount}</p>
              <p className="text-[11px] text-emerald-600 mt-1">
                {tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0}% completion
              </p>
            </div>
            <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 size={18} />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200/90 p-5 flex items-center justify-between shadow-2xs">
            <div>
              <p className="text-xs font-semibold text-gray-500">High Priority</p>
              <p className="text-2xl font-bold text-rose-600 mt-1">
                {tasks.filter((t) => !t.completed && (t.priority?.includes('High') || t.priority?.includes('Urgent'))).length}
              </p>
              <p className="text-[11px] text-rose-600 mt-1">Escalated items</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertCircle size={18} />
            </div>
          </div>
        </div>

        {/* Task Composer Box */}
        <div className="bg-white rounded-3xl border border-gray-200/90 shadow-sm p-6 space-y-4">
          <h3 className="font-bold text-gray-900 text-sm flex items-center gap-2">
            <Plus size={16} className="text-amber-600" />
            Add New Follow-up Task
          </h3>
          <form onSubmit={handleAddTask} className="space-y-3">
            <input
              type="text"
              placeholder="What needs to be done today?"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="w-full px-4 py-3 bg-[#F8FAFC] border border-gray-200 rounded-2xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#D4AF37] focus:bg-white transition"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-bold text-gray-500 block mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-full text-xs bg-white text-gray-700 font-medium focus:outline-none focus:border-[#D4AF37]"
                >
                  <option value="Low Priority">Low Priority</option>
                  <option value="Medium Priority">Medium Priority</option>
                  <option value="High Priority">High Priority</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-500 block mb-1">CRM Role / Assignee</label>
                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full px-3.5 py-2.5 border-2 border-[#D4AF37] rounded-full text-xs font-semibold bg-white text-gray-800 focus:outline-none"
                >
                  <option value="Assign to Self">Assign to Self</option>
                  <optgroup label="Platform CRM Roles">
                    {allCrmRoles.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </optgroup>
                  {availableStaff.length > 0 && (
                    <optgroup label="Active Employees">
                      {availableStaff.map((staff) => (
                        <option key={staff.id || staff.name} value={staff.name}>
                          {staff.name} ({staff.roleName || 'Staff'})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={submitting || !taskTitle.trim()}
                  className="w-full py-2.5 bg-gradient-to-r from-[#B8860B] via-[#D4AF37] to-[#996F08] hover:opacity-95 text-white rounded-full text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
                >
                  <Plus size={15} />
                  + Add Task
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Task List Container */}
        <div className="bg-white rounded-3xl border border-gray-200/90 shadow-sm p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <span className="font-bold text-gray-900 text-sm">Tasks List</span>
              <span className="text-xs text-gray-400">({filteredTasks.length})</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex bg-gray-100 rounded-full p-1 text-xs">
                {['ALL', 'PENDING', 'COMPLETED'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setActiveFilter(f)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                      activeFilter === f ? 'bg-[#D4AF37] text-[#1E1402] font-bold shadow-2xs' : 'text-gray-500 hover:text-gray-900'
                    }`}
                  >
                    {f === 'ALL' ? `All (${tasks.length})` : f === 'PENDING' ? `Pending (${pendingCount})` : `Done (${completedCount})`}
                  </button>
                ))}
              </div>

              {completedCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearCompleted}
                  className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer ml-2"
                >
                  Clear Completed
                </button>
              )}
            </div>
          </div>

          {filteredTasks.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <CheckSquare size={24} />
              </div>
              <p className="text-sm font-bold text-slate-700">No tasks found for today</p>
              <p className="text-xs text-slate-400">Add a follow-up task above to stay on top of deliverables!</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredTasks.map((t) => (
                <div
                  key={t.id}
                  className="bg-[#F8FAFC] hover:bg-gray-100/70 border border-gray-200/80 rounded-2xl p-4 flex items-start justify-between gap-3 transition"
                >
                  <div className="flex items-start gap-3 flex-grow">
                    <button
                      type="button"
                      onClick={() => handleToggleTask(t)}
                      className="mt-0.5 text-[#B8860B] hover:opacity-80 transition cursor-pointer shrink-0"
                    >
                      {t.completed ? <CheckCircle2 size={19} className="text-[#B8860B]" /> : <Circle size={19} className="text-gray-300 hover:text-[#B8860B]" />}
                    </button>
                    <div className="space-y-1.5 flex-grow">
                      <p className={`text-xs font-medium leading-relaxed ${t.completed ? 'line-through text-gray-400' : 'text-gray-900'}`}>
                        {t.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[10px]">
                        <span className={`px-2.5 py-0.5 rounded-full border font-bold ${getPriorityBadge(t.priority)}`}>
                          {t.priority}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full border border-amber-200 bg-amber-50/80 text-amber-800 font-semibold">
                          {t.assignedTo}
                        </span>
                        <span className="text-gray-400">Today</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteTask(t.id)}
                    className="p-1 text-gray-400 hover:text-rose-600 rounded-lg cursor-pointer transition"
                    title="Delete task"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: FLOATING LAUNCHER BUTTON & POPUP WIDGET (Gold & Gold Metallic Theme)
  // =========================================================================
  return (
    <>
      {/* 1. Floating Circular Launcher Button (Bottom Right) with Gold Theme */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-gradient-to-tr from-[#996F08] via-[#D4AF37] to-[#F5D77F] hover:from-[#805C06] hover:to-[#DFBA53] text-[#1E1402] shadow-2xl flex items-center justify-center transition transform hover:scale-105 active:scale-95 cursor-pointer ring-2 ring-[#F3CE65]/60"
        title="Daily Follow-up Tasks"
        aria-label="Daily Follow-up Tasks"
      >
        <ListTodo size={24} className="text-[#1E1402]" />
        {pendingCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1.5 bg-rose-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-white shadow-xs">
            {pendingCount}
          </span>
        )}
      </button>

      {/* 2. Floating Popup Card Widget with Gold & Gold Header */}
      {isOpen && (
        <div className="fixed bottom-24 right-6 w-[360px] sm:w-[410px] max-w-[calc(100vw-2.5rem)] bg-white rounded-3xl shadow-2xl border border-amber-200/60 overflow-hidden z-50 animate-in slide-in-from-bottom-5 duration-150 flex flex-col">
          {/* Gold & Gold Metallic Gradient Top Header */}
          <div className="bg-gradient-to-r from-[#B8860B] via-[#F3CE65] to-[#AA771C] text-[#1E1402] px-5 py-4 flex items-center justify-between shadow-xs border-b border-[#D4AF37]/40">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#1E1402]/10 flex items-center justify-center">
                <ListTodo size={17} className="text-[#1E1402]" />
              </div>
              <h3 className="font-extrabold text-[#1E1402] text-sm tracking-wide">
                Daily Follow-up Tasks
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-full text-[#1E1402]/70 hover:text-[#1E1402] hover:bg-black/10 transition cursor-pointer"
              title="Close"
            >
              <X size={17} />
            </button>
          </div>

          {/* Form Composer Area */}
          <div className="p-4 space-y-3 bg-white border-b border-gray-100">
            <form onSubmit={handleAddTask} className="space-y-2.5">
              <input
                type="text"
                placeholder="What needs to be done today?"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="w-full px-4 py-2.5 bg-[#F8FAFC] border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#D4AF37] focus:bg-white transition"
              />

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-full text-xs bg-white text-gray-700 font-medium focus:outline-none focus:border-[#D4AF37]"
                >
                  <option value="Low Priority">Low Priority</option>
                  <option value="Medium Priority">Medium Priority</option>
                  <option value="High Priority">High Priority</option>
                  <option value="Urgent">Urgent</option>
                </select>

                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full px-3 py-2 border-2 border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/30 rounded-full text-xs font-semibold bg-white text-gray-800 focus:outline-none"
                >
                  <option value="Assign to Self">Assign to Self</option>
                  <optgroup label="CRM Roles">
                    {allCrmRoles.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </optgroup>
                  {availableStaff.length > 0 && (
                    <optgroup label="Active Employees">
                      {availableStaff.map((staff) => (
                        <option key={staff.id || staff.name} value={staff.name}>
                          {staff.name} ({staff.roleName || 'Staff'})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <button
                type="submit"
                disabled={submitting || !taskTitle.trim()}
                className="w-full py-2 bg-gradient-to-r from-[#B8860B] via-[#D4AF37] to-[#996F08] hover:opacity-95 text-white font-extrabold rounded-full text-xs flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                <Plus size={14} />
                + Add Task
              </button>
            </form>
          </div>

          {/* Filter Pills */}
          <div className="px-4 py-2 bg-[#FAFBFD] border-b border-gray-100 flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1">
              {['ALL', 'PENDING', 'COMPLETED'].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setActiveFilter(f)}
                  className={`px-2.5 py-0.5 rounded-full font-semibold transition cursor-pointer ${
                    activeFilter === f ? 'bg-[#D4AF37] text-[#1E1402] font-bold shadow-2xs' : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {f === 'ALL' ? `All (${tasks.length})` : f === 'PENDING' ? `Pending (${pendingCount})` : `Done (${completedCount})`}
                </button>
              ))}
            </div>

            {completedCount > 0 && (
              <button
                type="button"
                onClick={handleClearCompleted}
                className="text-[10px] text-rose-600 hover:underline font-medium cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Tasks List */}
          <div className="p-3 max-h-[260px] overflow-y-auto space-y-2 bg-white">
            {filteredTasks.length === 0 ? (
              <div className="py-8 flex flex-col items-center justify-center text-center space-y-1.5">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <CheckSquare size={20} />
                </div>
                <p className="text-xs font-bold text-slate-700">No tasks for today</p>
                <p className="text-[11px] text-slate-400">Add a follow-up task above!</p>
              </div>
            ) : (
              filteredTasks.map((t) => (
                <div
                  key={t.id}
                  className="bg-[#F8FAFC] hover:bg-gray-100/70 border border-gray-200/70 rounded-2xl p-2.5 flex items-start justify-between gap-2.5 transition"
                >
                  <div className="flex items-start gap-2.5 flex-grow">
                    <button
                      type="button"
                      onClick={() => handleToggleTask(t)}
                      className="mt-0.5 text-[#B8860B] hover:opacity-80 transition cursor-pointer shrink-0"
                    >
                      {t.completed ? (
                        <CheckCircle2 size={17} className="text-[#B8860B]" />
                      ) : (
                        <Circle size={17} className="text-gray-300 hover:text-[#B8860B]" />
                      )}
                    </button>
                    <div className="space-y-1 flex-grow">
                      <p
                        className={`text-xs leading-snug font-medium ${
                          t.completed ? 'line-through text-gray-400' : 'text-gray-800'
                        }`}
                      >
                        {t.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className={`px-2 py-0.2 rounded-full border font-bold ${getPriorityBadge(t.priority)}`}>
                          {t.priority}
                        </span>
                        <span className="px-2 py-0.2 rounded-full border border-amber-200 bg-amber-50/80 text-amber-800 font-medium">
                          {t.assignedTo}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteTask(t.id)}
                    className="p-1 text-gray-400 hover:text-rose-600 rounded-lg cursor-pointer transition shrink-0"
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Footer summary */}
          <div className="px-4 py-2.5 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500">
            <span>
              <strong>{completedCount}</strong> of <strong>{tasks.length}</strong> tasks completed
            </span>
            <span className="text-[10px] text-amber-700 font-bold">
              {tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0}% done
            </span>
          </div>
        </div>
      )}
    </>
  );
};

export default DailyFollowUpTasksWidget;

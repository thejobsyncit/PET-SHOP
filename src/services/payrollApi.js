const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? 'https://pet-shop-server-ten.vercel.app/api' : 'http://localhost:5001/api');

export const PAYROLL_API_URL =
  import.meta.env.VITE_PAYROLL_API_URL ||
  `${(import.meta.env.VITE_HR_API_URL || `${API_BASE_URL.replace(/\/+$/, '')}/hr`).replace(/\/+$/, '')}/payroll`;

const getAuthHeaders = () => {
  try {
    const saTok = localStorage.getItem('joshpetshub_token');
    const saUser = JSON.parse(localStorage.getItem('joshpetshub_user') || 'null');
    const crmTok = localStorage.getItem('joshpetshub_crm_token');
    const crmUser = JSON.parse(localStorage.getItem('joshpetshub_crm_user') || 'null');
    const crmIsSuper = crmUser && (crmUser.roleId === 'crm_role_superadmin' || crmUser.email === 'superadmin@joshpetshub.com');
    const token =
      (saTok && saUser?.role === 'SUPERADMIN' ? saTok : null) ||
      (crmTok && crmIsSuper ? crmTok : null) ||
      saTok ||
      crmTok ||
      'demo-superadmin-token';
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  } catch {
    return {
      'Content-Type': 'application/json',
      Authorization: 'Bearer demo-superadmin-token',
    };
  }
};

const request = async (endpoint, options = {}) => {
  const url = endpoint.startsWith('http') ? endpoint : `${PAYROLL_API_URL}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `Payroll API Error: ${response.status}`);
  }
  return data;
};

export const payrollApi = {
  getRuns: () => request('/runs'),
  getRun: (runId) => request(`/runs/${encodeURIComponent(runId)}`),
  generateRun: (payPeriod, cutoffDate) =>
    request('/runs/generate', {
      method: 'POST',
      body: JSON.stringify({ payPeriod, cutoffDate }),
    }),
  recalculateRun: (runId) =>
    request(`/runs/${encodeURIComponent(runId)}/recalculate`, {
      method: 'POST',
    }),
  reviewRun: (runId) =>
    request(`/runs/${encodeURIComponent(runId)}/review`, {
      method: 'POST',
    }),
  publishRun: (runId) =>
    request(`/runs/${encodeURIComponent(runId)}/publish`, {
      method: 'POST',
    }),
  updatePaymentStatus: (runId, paymentStatus) =>
    request(`/runs/${encodeURIComponent(runId)}/payment-status`, {
      method: 'POST',
      body: JSON.stringify({ paymentStatus }),
    }),
  getAgreements: () => request('/agreements'),
  getAgreement: (employeeId) => request(`/agreements/${encodeURIComponent(employeeId)}`),
  updateAgreement: (employeeId, payload) =>
    request(`/agreements/${encodeURIComponent(employeeId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getEmployeePayslip: (employeeId, period) =>
    request(`/payslip/${encodeURIComponent(employeeId)}${period ? `?period=${encodeURIComponent(period)}` : ''}`),
  getExportCsvUrl: (runId) => `${PAYROLL_API_URL}/runs/${encodeURIComponent(runId)}/export`,
};

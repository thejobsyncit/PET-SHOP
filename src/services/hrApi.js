const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? 'https://pet-shop-server-ten.vercel.app/api' : 'http://localhost:5001/api');

export const HR_API_URL =
  import.meta.env.VITE_HR_API_URL ||
  `${API_BASE_URL.replace(/\/+$/, '')}/hr`;

export const hrApiRequest = async (endpoint, options = {}) => {
  const url = endpoint.startsWith('http') ? endpoint : `${HR_API_URL}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `HR API Error: ${response.status}`);
  }
  return data;
};

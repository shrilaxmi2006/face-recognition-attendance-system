import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

const api = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

// Request interceptor to attach JWT Bearer token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('attendance_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle unauthorized redirects gracefully
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      // Token expired or invalid
      const currentPath = window.location.pathname;
      if (currentPath !== '/login' && !currentPath.includes('login')) {
        localStorage.removeItem('attendance_token');
        localStorage.removeItem('attendance_user');
      }
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (credentials) => api.post('/auth/login', credentials),
  logout: () => api.post('/auth/logout'),
  getMe: () => api.get('/auth/me'),
};

export const dashboardAPI = {
  getStats: () => api.get('/dashboard/stats'),
};

export const studentsAPI = {
  getAll: (params) => api.get('/students', { params }),
  getById: (studentId) => api.get(`/students/${studentId}`),
  create: (data) => api.post('/students', data),
  update: (studentId, data) => api.put(`/students/${studentId}`, data),
  delete: (studentId) => api.delete(`/students/${studentId}`),
  deleteBiometrics: (studentId) => api.delete(`/students/${studentId}/biometrics`),
};

export const facesAPI = {
  register: (data) => api.post('/faces/register', data),
  recognize: (data) => api.post('/faces/recognize', data),
  detectOnly: (data) => api.post('/faces/detect-only', data),
};

export const attendanceAPI = {
  getAll: (params) => api.get('/attendance', { params }),
  manualMark: (data) => api.post('/attendance', data),
  getByStudent: (studentId) => api.get(`/attendance/student/${studentId}`),
  deleteRecord: (id) => api.delete(`/attendance/${id}`),
  markAttendance: (data) => api.post('/attendance/mark', data),
  getMyAttendance: () => api.get('/attendance/my'),
  getTodayAttendance: (params) => api.get('/attendance/today', { params }),
};

export const studentAttendanceAPI = {
  getStatus: (params) => api.get('/student/attendance/status', { params }),
  verifyAndMark: (data) => api.post('/student/attendance/verify', data),
  getHistory: (params) => api.get('/student/attendance/history', { params }),
  getSummary: (params) => api.get('/student/attendance/summary', { params }),
};

export const sessionsAPI = {
  getAll: () => api.get('/sessions'),
  getActive: () => api.get('/sessions/active'),
  create: (data) => api.post('/sessions', data),
  start: (id) => api.post(`/sessions/${id}/start`),
  end: (id) => api.post(`/sessions/${id}/end`),
  delete: (id) => api.delete(`/sessions/${id}`),
};

export const reportsAPI = {
  getSummary: (params) => api.get('/reports/summary', { params }),
  exportReportUrl: (format = 'csv', filters = {}) => {
    const query = new URLSearchParams({ format, ...filters }).toString();
    return `${API_BASE_URL}/api/reports/export?${query}`;
  },
};

export default api;

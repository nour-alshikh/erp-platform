import axios from 'axios';
import { getLocale } from '@/lib/i18n';
import { announceRefused } from './refused';

const client = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
});

client.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers['Accept-Language'] = getLocale();
  return config;
});

client.interceptors.response.use(
  (res) => res,
  (err) => {
    // On the login page a 401 is a wrong password: leaving would hide its message.
    if (err.response?.status === 401 && typeof window !== 'undefined' && window.location.pathname !== '/login') {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    if (err.response?.status === 422 && err.response.data?.errors) announceRefused(err.response.data.errors);
    return Promise.reject(err);
  }
);

export default client;

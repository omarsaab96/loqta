import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL
});

export const apiOrigin = new URL(import.meta.env.VITE_API_URL).origin;

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("loqta_access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = String(error?.config?.url ?? "");
    const isLoginRequest = requestUrl.includes("/auth/login");
    if (status === 401 && !isLoginRequest && window.location.pathname !== "/login") {
      localStorage.removeItem("loqta_access_token");
      localStorage.removeItem("loqta_refresh_token");
      const redirect = `${window.location.pathname}${window.location.search}`;
      window.location.assign(`/login?redirect=${encodeURIComponent(redirect)}`);
    }
    return Promise.reject(error);
  }
);

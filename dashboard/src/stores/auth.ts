import { defineStore } from "pinia";
import { api } from "../api";

export type Role = "system_admin" | "admin" | "merchant" | "customer";
type User = { _id: string; name: string; email?: string; phone?: string; role: Role };
type MerchantProfile = { _id: string; requiresBranches?: boolean; fulfillmentMethods?: string[]; currencies?: string[] };
const dashboardRoles = new Set<Role>(["system_admin", "admin", "merchant"]);

export class DashboardAccessError extends Error {
  constructor() {
    super("This account cannot access the dashboard.");
    this.name = "DashboardAccessError";
  }
}

export const useAuthStore = defineStore("auth", {
  state: () => ({ user: null as User | null, merchantProfile: null as MerchantProfile | null, loading: false }),
  getters: {
    isAdmin: (state) => state.user?.role === "system_admin" || state.user?.role === "admin",
    isMerchant: (state) => state.user?.role === "merchant",
    hasDashboardAccess: (state) => Boolean(state.user && dashboardRoles.has(state.user.role))
  },
  actions: {
    async login(email: string, password: string) {
      this.loading = true;
      try {
        const { data } = await api.post("/auth/login", { email, password });
        const user = data.data.user as User;
        localStorage.setItem("loqta_access_token", data.data.accessToken);
        localStorage.setItem("loqta_refresh_token", data.data.refreshToken);
        this.user = user;
        if (!dashboardRoles.has(user.role)) {
          await this.logout();
          throw new DashboardAccessError();
        }
        await this.loadMerchantProfile();
      } finally {
        this.loading = false;
      }
    },
    async me() {
      const { data } = await api.get("/auth/me");
      const user = data.data as User;
      this.user = user;
      if (!dashboardRoles.has(user.role)) {
        await this.logout();
        throw new DashboardAccessError();
      }
      await this.loadMerchantProfile();
    },
    async loadMerchantProfile() {
      if (this.user?.role !== "merchant") {
        this.merchantProfile = null;
        return;
      }
      const { data } = await api.get("/merchants/me");
      this.merchantProfile = data.data;
    },
    async logout() {
      const accessToken = localStorage.getItem("loqta_access_token");
      const refreshToken = localStorage.getItem("loqta_refresh_token");
      localStorage.removeItem("loqta_access_token");
      localStorage.removeItem("loqta_refresh_token");
      this.user = null;
      this.merchantProfile = null;

      if (accessToken) {
        void api.post(
          "/auth/logout",
          refreshToken ? { refreshToken } : {},
          { headers: { Authorization: `Bearer ${accessToken}` } }
        ).catch(() => undefined);
      }
    }
  }
});

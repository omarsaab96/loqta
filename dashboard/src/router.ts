import { createRouter, createWebHistory } from "vue-router";
import LoginView from "./views/LoginView.vue";
import ResetPasswordView from "./views/ResetPasswordView.vue";
import OverviewView from "./views/OverviewView.vue";
import TableView from "./views/TableView.vue";
import ProductTypesView from "./views/ProductTypesView.vue";
import MerchantProfileView from "./views/MerchantProfileView.vue";
import ProductsView from "./views/ProductsView.vue";
import InventoryView from "./views/InventoryView.vue";
import OrdersView from "./views/OrdersView.vue";
import ForbiddenView from "./views/ForbiddenView.vue";
import SendNotificationView from "./views/SendNotificationView.vue";
import CategoriesView from "./views/CategoriesView.vue";
import MerchantTypesView from "./views/MerchantTypesView.vue";
import UnitsView from "./views/UnitsView.vue";
import UsersView from "./views/UsersView.vue";
import CurrenciesView from "./views/CurrenciesView.vue";
import AccountProfileView from "./views/AccountProfileView.vue";
import { useAuthStore, type Role } from "./stores/auth";

type DashboardRouteMeta = {
  requiresAuth?: boolean;
  roles?: Role[];
};

export type NavItem = {
  label: string;
  path: string;
  roles: Role[];
};

const adminRoles: Role[] = ["system_admin", "admin"];
const merchantRoles: Role[] = ["merchant"];
const staffRoles: Role[] = ["system_admin", "admin", "merchant"];

const protectedMeta = (roles: Role[]): DashboardRouteMeta => ({ requiresAuth: true, roles });

export const navItems: NavItem[] = [
  { label: "Dashboard", path: "/", roles: staffRoles },
  { label: "Analytics", path: "/analytics", roles: adminRoles },
  { label: "Merchant Types", path: "/merchant-types", roles: adminRoles },
  { label: "Product Types", path: "/product-types", roles: adminRoles },
  { label: "Product Categories", path: "/categories", roles: adminRoles },
  { label: "Units", path: "/units", roles: adminRoles },
  { label: "Currencies", path: "/currencies", roles: adminRoles },
  { label: "Products", path: "/products", roles: adminRoles },
  { label: "Products", path: "/merchant/products", roles: merchantRoles },
  { label: "Inventory", path: "/inventory", roles: merchantRoles },
  { label: "Orders", path: "/orders", roles: staffRoles },
  { label: "Branches", path: "/branches", roles: merchantRoles },
  { label: "Merchants", path: "/merchants", roles: adminRoles },
  { label: "Users", path: "/users", roles: adminRoles },
  { label: "Ratings", path: "/ratings", roles: staffRoles },
  { label: "Reports", path: "/reports", roles: staffRoles },
  { label: "Notifications", path: "/notifications", roles: staffRoles },
  { label: "Send Notification", path: "/send-notification", roles: adminRoles },
  { label: "System Incidents", path: "/system-incidents", roles: adminRoles },
  { label: "Audit Logs", path: "/audit-logs", roles: ["system_admin"] },
];

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/login", component: LoginView },
    { path: "/reset-password", component: ResetPasswordView },
    { path: "/forbidden", component: ForbiddenView, meta: { requiresAuth: true } },
    { path: "/", component: OverviewView, meta: protectedMeta(staffRoles) },
    { path: "/profile", component: AccountProfileView, meta: protectedMeta(adminRoles) },
    { path: "/merchant/profile", component: MerchantProfileView, meta: protectedMeta(merchantRoles) },
    { path: "/merchant/products", component: ProductsView, meta: protectedMeta(merchantRoles) },
    { path: "/products", component: ProductsView, meta: protectedMeta(adminRoles) },
    { path: "/inventory", component: InventoryView, meta: protectedMeta(merchantRoles) },
    { path: "/orders", component: OrdersView, meta: protectedMeta(staffRoles) },
    { path: "/merchant-types", component: MerchantTypesView, meta: protectedMeta(adminRoles) },
    { path: "/categories", component: CategoriesView, meta: protectedMeta(adminRoles) },
    { path: "/units", component: UnitsView, meta: protectedMeta(adminRoles) },
    { path: "/currencies", component: CurrenciesView, meta: protectedMeta(adminRoles) },
    { path: "/product-types", component: ProductTypesView, meta: protectedMeta(adminRoles) },
    { path: "/send-notification", component: SendNotificationView, meta: protectedMeta(adminRoles) },
    { path: "/users", component: UsersView, meta: protectedMeta(adminRoles) },
    { path: "/:resource(merchants|analytics)", component: TableView, props: true, meta: protectedMeta(adminRoles) },
    { path: "/:resource(audit-logs)", component: TableView, props: true, meta: protectedMeta(["system_admin"]) },
    { path: "/:resource(system-incidents)", component: TableView, props: true, meta: protectedMeta(adminRoles) },
    { path: "/:resource(branches)", component: TableView, props: true, meta: protectedMeta(merchantRoles) },
    { path: "/:resource(reports|ratings|notifications)", component: TableView, props: true, meta: protectedMeta(staffRoles) }
  ]
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  const hasToken = Boolean(localStorage.getItem("loqta_access_token"));

  if (to.path === "/login") {
    if (hasToken && !auth.user) await auth.me().catch(() => auth.logout());
    if (auth.user && !auth.hasDashboardAccess) {
      await auth.logout();
      return true;
    }
    return auth.user ? "/" : true;
  }

  if (!to.meta.requiresAuth) return true;
  if (!hasToken) return { path: "/login", query: { redirect: to.fullPath } };

  if (!auth.user) {
    try {
      await auth.me();
    } catch {
      auth.logout();
      return { path: "/login", query: { redirect: to.fullPath } };
    }
  }

  const roles = (to.meta as DashboardRouteMeta).roles;
  if (!auth.hasDashboardAccess) {
    await auth.logout();
    return { path: "/login" };
  }
  return !roles?.length || (auth.user && roles.includes(auth.user.role)) ? true : { path: "/forbidden" };
});

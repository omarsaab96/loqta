<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import { api } from "./api";
import { useAuthStore } from "./stores/auth";
import { navItems } from "./router";

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const unreadNotifications = ref(0);
const notificationStream = ref<EventSource | null>(null);
const isLoggingOut = ref(false);
const nav = computed(() => navItems.filter((item) => {
  if (!auth.user || !item.roles.includes(auth.user.role)) return false;
  if (item.path === "/branches" && auth.isMerchant) return auth.merchantProfile?.requiresBranches === true;
  return true;
}));
const initials = computed(() => auth.user?.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "U");
const profilePath = computed(() => auth.isMerchant ? "/merchant/profile" : "/profile");
const authShellPaths = new Set(["/login", "/reset-password"]);

const loadUnreadNotifications = async () => {
  if (!auth.user) {
    unreadNotifications.value = 0;
    return;
  }

  unreadNotifications.value = (await api.get("/notifications/unread-count")).data.data.count;
};

const closeNotificationStream = () => {
  notificationStream.value?.close();
  notificationStream.value = null;
};

const connectNotificationStream = () => {
  closeNotificationStream();
  const token = localStorage.getItem("loqta_access_token");
  if (!auth.user || !token || !api.defaults.baseURL) return;
  const stream = new EventSource(`${api.defaults.baseURL}/notifications/stream?token=${encodeURIComponent(token)}`);
  stream.addEventListener("notifications.changed", () => {
    loadUnreadNotifications();
    window.dispatchEvent(new CustomEvent("notifications:changed"));
  });
  notificationStream.value = stream;
};

const logout = async () => {
  if (isLoggingOut.value) return;
  isLoggingOut.value = true;
  try {
    closeNotificationStream();
    await auth.logout();
    await router.replace("/login");
  } finally {
    isLoggingOut.value = false;
  }
};

watch(() => auth.user?._id, () => {
  loadUnreadNotifications();
  connectNotificationStream();
}, { immediate: true });
watch(() => route.fullPath, () => loadUnreadNotifications());
onBeforeUnmount(closeNotificationStream);
</script>

<template>
  <main v-if="authShellPaths.has($route.path)" class="login-shell">
    <RouterView />
  </main>
  <div v-else class="app-shell">
    <aside class="sidebar">
      <div>
        <div class="brand">
          <img src="./assets/images/logoLightBlue.png" alt="Loqta" />
        </div>
        <nav>
          <RouterLink v-for="item in nav" :key="item.path" :to="item.path">
            <span>{{ item.label }}</span>
            <span v-if="item.path === '/notifications' && unreadNotifications" class="badge">{{ unreadNotifications
              }}</span>
          </RouterLink>
        </nav>
      </div>
      <div class="sidebar-footer">
        <RouterLink class="user-card" :to="profilePath">
          <span class="avatar">{{ initials }}</span>
          <span class="user-meta">
            <strong>{{ auth.user?.name }}</strong>
            <small>{{ auth.user?.role }}</small>
          </span>
        </RouterLink>
        <button type="button" class="logoutBtn" :disabled="isLoggingOut" @click="logout">Logout</button>
      </div>
    </aside>
    <section class="content">
      <RouterView />
    </section>
  </div>
</template>

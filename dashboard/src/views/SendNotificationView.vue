<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch, nextTick } from "vue";
import Multiselect from "@vueform/multiselect";
import "@vueform/multiselect/themes/default.css";
import { api } from "../api";
import { formatLocalDateTime } from "../utils/format";
import CustomSelect from "../components/CustomSelect.vue";
import PaginationBar from "../components/PaginationBar.vue";
import SkeletonLoader from "../components/SkeletonLoader.vue";
import lottie from "lottie-web";
import type { AnimationItem } from "lottie-web";
import loadingAnimation from "../assets/animations/empty.json";

type User = { _id: string; name: string; email?: string; phone?: string; role: string };
type SentNotification = {
  _id: string;
  title: string;
  body: string;
  type: string;
  target: string;
  roles?: string[];
  recipientCount: number;
  sentBy?: { name?: string; email?: string; phone?: string };
  createdAt: string;
};

const roles = ["customer", "merchant", "admin", "system_admin"];
const notificationTypeOptions = [
  { value: "announcement", label: "Announcement" },
  { value: "promotion", label: "Promotion" },
  { value: "test", label: "Test" }
];
const notificationTargetOptions = [
  { value: "all", label: "All active users" },
  { value: "roles", label: "Group of users" },
  { value: "users", label: "Selected users" }
];
const users = ref<User[]>([]);
const sentNotifications = ref<SentNotification[]>([]);
const sentTotal = ref(0);
const sentPage = ref(1);
const sentLimit = ref(20);
const loading = ref(true);
const loadingUsers = ref(false);
const sending = ref(false);
const message = ref("");
const formError = ref("");
const showForm = ref(false);
const form = reactive({
  title: "",
  body: "",
  type: "announcement",
  target: "all",
  roles: [] as string[],
  userIds: [] as string[]
});

const lottieContainer = ref<HTMLDivElement | null>(null);
let animation: AnimationItem | null = null;

const startLottie = async () => {
  await nextTick();

  if (!lottieContainer.value || animation) return;

  animation = lottie.loadAnimation({
    container: lottieContainer.value,
    renderer: "svg",
    loop: true,
    autoplay: true,
    animationData: loadingAnimation,
  });
};

const stopLottie = () => {
  animation?.destroy();
  animation = null;
};

watch(
  [loading, () => sentNotifications.value.length],
  ([isLoading, count]) => {
    if (!isLoading && count === 0) {
      startLottie();
    } else {
      stopLottie();
    }
  },
  { immediate: true }
);

onBeforeUnmount(stopLottie);

let userSearchTimer: ReturnType<typeof setTimeout>;

const selectedUsersLabel = computed(() => form.userIds.length ? `${form.userIds.length} selected` : "No users selected");
const userOptions = computed(() => users.value.map((user) => ({
  value: user._id,
  label: user.name || user.email || user.phone || "Unnamed user",
  contact: user.email ?? user.phone ?? "No contact",
  role: user.role
})));

const loadUsers = async (query = "") => {
  loadingUsers.value = true;
  try {
    users.value = (await api.get("/users", { params: query ? { q: query } : undefined })).data.data.items;
  } finally {
    loadingUsers.value = false;
  }
};

const searchUsers = (query: string) => {
  clearTimeout(userSearchTimer);
  userSearchTimer = setTimeout(() => loadUsers(query.trim()), 600);
};

const loadSentNotifications = async () => {
  const { data } = await api.get("/notifications/admin/sent", { params: { page: sentPage.value, limit: sentLimit.value } });
  sentNotifications.value = data.data.items;
  sentTotal.value = data.data.total ?? sentNotifications.value.length;
};

const changeSentPage = async (nextPage: number) => {
  sentPage.value = nextPage;
  await loadSentNotifications();
};
const changeSentLimit = async (nextLimit: number) => {
  sentLimit.value = nextLimit;
  sentPage.value = 1;
  await loadSentNotifications();
};

const openForm = () => {
  formError.value = "";
  message.value = "";
  showForm.value = true;
};

onMounted(async () => {
  loading.value = true;

  try {
    await Promise.all([loadUsers(), loadSentNotifications()]);
  } finally {
    loading.value = false;
  }
});

onBeforeUnmount(() => clearTimeout(userSearchTimer));

const send = async () => {
  formError.value = "";
  if (form.title.trim().length < 2) {
    formError.value = "Title must be at least 2 characters.";
    return;
  }
  if (form.body.trim().length < 2) {
    formError.value = "Message must be at least 2 characters.";
    return;
  }
  if (form.target === "roles" && !form.roles.length) {
    formError.value = "Select at least one group.";
    return;
  }
  if (form.target === "users" && !form.userIds.length) {
    formError.value = "Select at least one user.";
    return;
  }

  sending.value = true;
  message.value = "";
  try {
    const { data } = await api.post("/notifications/admin/send", form);
    message.value = `Notification sent to ${data.data.sent} user${data.data.sent === 1 ? "" : "s"}.`;
    form.title = "";
    form.body = "";
    form.roles = [];
    form.userIds = [];
    form.target = "all";
    form.type = "announcement";
    showForm.value = false;
    sentPage.value = 1;
    await loadSentNotifications();
  } catch (error: any) {
    const details = error?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    formError.value = String(firstDetail || error?.response?.data?.error?.message || error?.response?.data?.message || "Could not send notification.");
  } finally {
    sending.value = false;
  }
};
</script>

<template>
  <section class="flexContainer">
    <header class="page-head">
      <h1 style="display:flex;gap:15px;">
        Send Notification<span class="title-count">{{ sentTotal }}</span>
      </h1>
      <button @click="openForm">Send notification</button>
    </header>

    <div v-if="loading">
      <SkeletonLoader width="260px" height="20px" style="margin-bottom: 20px;" />
      <SkeletonLoader variant="table" :rows="8" :columns="5" />
    </div>

    <div v-else-if="!sentNotifications.length" class="lottie-container">
      <div ref="lottieContainer" class="lottie-box"></div>
      No data
    </div>

    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Sent</th>
            <th>Title</th>
            <th>Body</th>
            <th>Type</th>
            <th>Target</th>
            <th>Recipients</th>
            <th>Sent By</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in sentNotifications" :key="item._id">
            <td>{{ formatLocalDateTime(item.createdAt) }}</td>
            <td>{{ item.title }}</td>
            <td>{{ item.body }}</td>
            <td>{{ item.type }}</td>
            <td>{{ item.target === "roles" ? item.roles?.join(", ") : item.target }}</td>
            <td>{{ item.recipientCount }}</td>
            <td>{{ item.sentBy?.name ?? item.sentBy?.email ?? item.sentBy?.phone ?? "Unknown" }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <PaginationBar :total="sentTotal" :page="sentPage" :limit="sentLimit" :loading="loading"
      @page-change="changeSentPage" @limit-change="changeSentLimit" />

    <Transition name="sheet">
      <div v-if="showForm" class="sheet-backdrop" @click.self="showForm = false">
        <section class="bottom-sheet">
          <header class="sheet-head">
            <h1>New Notification</h1>
            <button class="ghost dark" @click="showForm = false">Close</button>
          </header>

          <form class="sheet-form" novalidate @submit.prevent="send">
            <div class="flex" style="margin-bottom:20px;">
              <div class="leftDiv">
                <div class="entity">
                  <label>Send To</label>
                  <CustomSelect v-model="form.target" :options="notificationTargetOptions" />
                </div>

                <div class="group-picker" v-if="form.target === 'roles'">
                  <div class="group-grid-wrapper">
                    <!-- <label>Groups</label> -->
                    <label style="display:flex;align-items: center;justify-content: space-between;">
                      Groups
                      <span style="color:var(--mainRed)">{{ form.roles.length == 0 ? 'No users selected' :
                        form.roles.length+' selected'}}</span>
                    </label>

                    <label v-for="role in roles" :key="role" class="group-option"
                      :class="{ selected: form.roles.includes(role) }">
                      <input v-model="form.roles" type="checkbox" :value="role" />
                      <span class="group-option-main">
                        <strong>{{ role.replace("_", " ") }}</strong>
                        <!-- <small>Notification group</small> -->
                      </span>
                      <span class="group-option-check" aria-hidden="true"></span>
                    </label>
                  </div>
                </div>

                <div class="group-picker" v-if="form.target === 'users'">
                  <div class="group-grid-wrapper">
                    <label style="display:flex;align-items: center;justify-content: space-between;">
                      Users
                      <span v-if="form.target === 'users'" style="color:var(--mainRed)">{{ selectedUsersLabel }}</span>
                    </label>

                    <Multiselect v-model="form.userIds" class="user-multiselect" mode="multiple" :options="userOptions"
                      :searchable="true" :filter-results="false" :close-on-select="false" :loading="loadingUsers"
                      :hide-selected="false" placeholder="Select users" no-results-text="No matching users."
                      no-options-text="No users found." @open="loadUsers()" @search-change="searchUsers">
                      <template #option="{ option, isSelected }">
                        <span class="multiselect-user-option">
                          <span class="multiselect-user-main">
                            <div style="display:flex;align-items:baseline;gap:10px;">
                              <strong>{{ option.label }}</strong>
                              <span class="multiselect-user-role">{{ option.role }}</span>
                            </div>
                            <small>{{ option.contact }}</small>
                          </span>

                          <span v-if="isSelected(option)" class="multiselect-user-check">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16"
                              fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"
                              stroke-linejoin="round" class="feather feather-check">
                              <path d="M20 6L9 17l-5-5"></path>
                            </svg>
                          </span>
                        </span>
                      </template>
                      <template #tag="{ option, handleTagRemove, disabled }">
                        <span class="multiselect-user-tag">
                          {{ option.label }}
                          <button type="button" :disabled="disabled" @click="handleTagRemove(option, $event)">x</button>
                        </span>
                      </template>
                    </Multiselect>
                  </div>
                </div>
              </div>

              <div class="rightDiv">
                <div class="entity">
                  <label>Title</label>
                  <input v-model="form.title" required />
                </div>

                <div class="entity">
                  <label>Message</label>
                  <textarea v-model="form.body" required></textarea>
                </div>
              </div>
            </div>

            <div class="pill-picker" style="border:none;">
              <label>Type</label>
              <div class="pill-row">
                <button v-for="option in notificationTypeOptions" :key="option.value" type="button" class="choice-pill"
                  :class="{ selected: form.type === option.value }" @click="form.type = option.value">
                  {{ option.label }}
                </button>
              </div>
            </div>

            <p v-if="formError" class="error">{{ formError }}</p>
            <p v-if="message" class="state compact">{{ message }}</p>

            <div class="sheet-actions">
              <button type="button" class="ghost dark" @click="showForm = false">Cancel</button>
              <button :disabled="sending">{{ sending ? "Sending..." : "Send notification" }}</button>
            </div>
          </form>
        </section>
      </div>
    </Transition>

  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch, nextTick } from "vue";
import { api } from "../api";
import { useAuthStore, type Role } from "../stores/auth";
import CustomSelect from "../components/CustomSelect.vue";
import PhoneInput from "../components/PhoneInput.vue";
import PaginationBar from "../components/PaginationBar.vue";
import SkeletonLoader from "../components/SkeletonLoader.vue";
import lottie from "lottie-web";
import type { AnimationItem } from "lottie-web";
import loadingAnimation from "../assets/animations/empty.json";

type UserRow = {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
  role: Role;
  isActive: boolean;
};

const auth = useAuthStore();
const rows = ref<UserRow[]>([]);
const total = ref(0);
const page = ref(1);
const limit = ref(20);
const loading = ref(true);
const loadingSearch = ref(false);
const search = ref("");
const showForm = ref(false);
const editingId = ref<string | null>(null);
const formError = ref("");
const phoneValid = ref(true);
const form = reactive({
  name: "",
  email: "",
  phone: "",
  role: "customer" as Role,
  password: "",
  isActive: true
});
const roleOptions = computed<Role[]>(() => auth.user?.role === "system_admin"
  ? ["system_admin", "admin", "merchant", "customer"]
  : ["admin", "merchant", "customer"]);
const roleSelectOptions = computed(() => roleOptions.value.map((role) => ({ value: role, label: role })));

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
  [loading, () => rows.value.length],
  ([isLoading, rowCount]) => {
    if (!isLoading && rowCount === 0) {
      startLottie();
    } else {
      stopLottie();
    }
  },
  { immediate: true }
);

onBeforeUnmount(stopLottie);

let searchTimer: ReturnType<typeof setTimeout>;

const resetForm = () => {
  editingId.value = null;
  formError.value = "";
  form.name = "";
  form.email = "";
  form.phone = "";
  form.role = "customer";
  form.password = "";
  form.isActive = true;
};

const load = async (query = search.value.trim()) => {
  loading.value = true;
  try {
    const { data } = await api.get("/users", { params: { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) } });
    rows.value = data.data.items;
    total.value = data.data.total ?? rows.value.length;
  } finally {
    loading.value = false;
  }
};

const searchUsers = async (query = "") => {
  page.value = 1;
  loadingSearch.value = true;
  try {
    const { data } = await api.get("/users", { params: { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) } });
    rows.value = data.data.items;
    total.value = data.data.total ?? rows.value.length;
  } finally {
    loadingSearch.value = false;
  }
};

const changePage = async (nextPage: number) => {
  page.value = nextPage;
  await load();
};
const changeLimit = async (nextLimit: number) => {
  limit.value = nextLimit;
  page.value = 1;
  await load();
};

const openCreate = () => {
  resetForm();
  showForm.value = true;
};

const openEdit = (row: UserRow) => {
  formError.value = "";
  editingId.value = row._id;
  form.name = row.name ?? "";
  form.email = row.email ?? "";
  form.phone = row.phone ?? "";
  form.role = row.role;
  form.password = "";
  form.isActive = row.isActive !== false;
  showForm.value = true;
};

const validateForm = () => {
  if (form.name.trim().length < 2) return "Name must be at least 2 characters.";
  if (!form.email.trim() && !form.phone.trim()) return "Add an email or phone.";
  if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) return "Enter a valid email.";
  if (form.phone.trim() && !phoneValid.value) return "Enter a valid phone number.";
  if (!editingId.value && form.password.length < 8) return "Password must be at least 8 characters.";
  if (form.password && form.password.length < 8) return "Password must be at least 8 characters.";
  if (!roleOptions.value.includes(form.role)) return "You cannot assign this role.";
  return "";
};

const save = async () => {
  formError.value = validateForm();
  if (formError.value) return;

  const payload: Record<string, unknown> = {
    name: form.name.trim(),
    email: form.email.trim() || undefined,
    phone: form.phone.trim() || undefined,
    role: form.role,
    isActive: form.isActive
  };
  if (form.password) payload.password = form.password;

  try {
    if (editingId.value) await api.patch(`/users/${editingId.value}`, payload);
    else await api.post("/users", payload);
    showForm.value = false;
    resetForm();
    await load(search.value.trim());
  } catch (error: any) {
    const details = error?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    formError.value = String(firstDetail || error?.response?.data?.error?.message || error?.response?.data?.message || "Could not save user.");
  }
};

const remove = async (row: UserRow) => {
  if (!window.confirm(`Delete user "${row.name}"?`)) return;
  await api.delete(`/users/${row._id}`);
  await load(search.value.trim());
};

const exportUsers = async () => {
  const response = await api.get("/users/export", {
    params: search.value.trim() ? { q: search.value.trim() } : undefined,
    responseType: "blob"
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = "users.csv";
  link.click();
  URL.revokeObjectURL(url);
};

onMounted(load);
watch(search, (query) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => searchUsers(query.trim()), 600);
});
</script>

<template>
  <section class="flexContainer">
    <header class="page-head">
      <h1 style="display:flex;gap:15px;">
        Users <span class="title-count">{{ total }}</span>
      </h1>

      <div class="page-actions">
        <button class="ghost dark" @click="exportUsers">Export CSV</button>
        <button @click="openCreate">Create user</button>
      </div>
    </header>

    <div v-if="!loading" class="filters">
      <div class="search-wrap">
        <input v-model="search" class="search" placeholder="Search users" />
        <div v-if="loadingSearch" class="searchSpinner"></div>
      </div>
    </div>

    <div v-if="loading">
      <SkeletonLoader width="260px" height="20px" style="margin-bottom: 20px;" />
      <SkeletonLoader variant="table" :rows="8" :columns="5" />
    </div>

    <div v-else-if="!rows.length" class="lottie-container">
      <div ref="lottieContainer" class="lottie-box"></div>
      No data
    </div>

    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Phone</th>
            <th>User Type</th>
            <th>Active</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row._id">
            <td>{{ row.name }}</td>
            <td>{{ row.email ?? "Not set" }}</td>
            <td>{{ row.phone ?? "Not set" }}</td>
            <td>{{ row.role }}</td>
            <td>{{ row.isActive }}</td>
            <td>
              <button class="link-button" @click="openEdit(row)">Edit</button>
              <button class="link-button danger-link" @click="remove(row)">Delete</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <PaginationBar :total="total" :page="page" :limit="limit" :loading="loading" @page-change="changePage"
      @limit-change="changeLimit" />

    <Transition name="sheet">
      <div v-if="showForm" class="sheet-backdrop" @click.self="showForm = false">
        <section class="bottom-sheet">
          <header class="sheet-head">
            <h1>{{ editingId ? "Edit User" : "New User" }}</h1>
            <button class="ghost dark" @click="showForm = false">Close</button>
          </header>

          <form class="sheet-form" novalidate @submit.prevent="save">
            <div class="flex" style="margin-bottom:20px;">
              <div class="entitiesDiv">
                <div class="entity">
                  <label>Name</label>
                  <input v-model="form.name" placeholder="Full name" />
                </div>
                <div class="entity">
                  <label>Email</label>
                  <input v-model="form.email" type="email" placeholder="user@example.com" />
                </div>
                <div class="entity">
                  <label>Phone</label>
                  <PhoneInput v-model="form.phone" v-model:is-valid="phoneValid" />
                </div>
                <div class="entity">
                  <label>User Type</label>
                  <CustomSelect v-model="form.role" :options="roleSelectOptions" />
                </div>
                <div class="entity">
                  <label>Password</label>
                  <input v-model="form.password" type="password"
                    :placeholder="editingId ? 'Leave blank to keep current password' : 'Temporary password'" />
                </div>
              </div>
            </div>


            <label class="inline-check switch-check" for="user-active">
              <span>Active</span>
              <input id="user-active" v-model="form.isActive" type="checkbox" />
              <span class="toggle" aria-hidden="true"></span>
            </label>

            <p v-if="formError" class="error">{{ formError }}</p>
            <div class="sheet-actions">
              <button type="button" class="ghost dark" @click="showForm = false">Cancel</button>
              <button>{{ editingId ? "Save" : "Create" }}</button>
            </div>
          </form>
        </section>
      </div>
    </Transition>

  </section>
</template>

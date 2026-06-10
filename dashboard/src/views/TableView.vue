<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import Multiselect from "@vueform/multiselect";
import { api } from "../api";
import CustomSelect from "../components/CustomSelect.vue";
import DataTable from "../components/DataTable.vue";
import DatePickerField from "../components/DatePickerField.vue";
import MerchantsTable from "../components/MerchantsTable.vue";
import PhoneInput from "../components/PhoneInput.vue";
import { useAuthStore } from "../stores/auth";
import { slugFromText } from "../utils/slug";

const props = defineProps<{ resource: string }>();
const auth = useAuthStore();
const rows = ref<any[]>([]);
const total = ref(0);
const page = ref(1);
const limit = ref(20);
const searchQuery = ref("");
const loading = ref(true);
const auditActions = ref<string[]>([]);
const auditActors = ref<any[]>([]);
const loadingAuditActors = ref(false);
const auditActorRoles = ["system_admin", "admin", "merchant", "customer"];
const auditFilters = ref({ action: "", actorRole: "", actorId: "", dateFrom: "", dateTo: "" });
const incidentStatus = ref("");
const showBranchForm = ref(false);
const editingBranchId = ref<string | null>(null);
const branchFormError = ref("");
const branchPhoneValid = ref(true);
const branchForm = reactive({
  name: "",
  slug: "",
  phone: "",
  city: "",
  area: "",
  address: "",
  longitude: 0,
  latitude: 0,
  fulfillmentMethods: [] as string[],
  isActive: true
});
const auditActorOptions = computed(() => auditActors.value.map((actor) => ({
  value: actor._id,
  label: actor.name || actor.email || actor.phone || "Unknown actor",
  contact: actor.email ?? actor.phone ?? "No contact",
  role: actor.role ?? "unknown"
})));
const auditActionOptions = computed(() => [
  { value: "", label: "All actions" },
  ...auditActions.value.map((action) => ({ value: action, label: action }))
]);
const auditActorRoleOptions = [
  { value: "", label: "All actor roles" },
  ...auditActorRoles.map((role) => ({ value: role, label: role }))
];

const endpoints: Record<string, () => string> = {
  analytics: () => "/analytics/admin",
  "audit-logs": () => "/audit-logs",
  "system-incidents": () => "/system-incidents",
  reports: () => auth.isMerchant ? "/reports/merchant" : "/reports/admin",
  ratings: () => auth.isMerchant ? "/ratings/merchant" : "/ratings/admin"
};

const columns = computed(() => {
  if (props.resource === "users") {
    return [
      { key: "name", label: "Name" },
      { key: "email", label: "Email" },
      { key: "phone", label: "Phone" },
      { key: "role", label: "User Type" },
      { key: "isActive", label: "Active" }
    ];
  }

  if (props.resource === "merchant-types") {
    return [
      { key: "name", label: "Name" },
      { key: "slug", label: "Slug" },
      { key: "allowedProductTypes", label: "Allowed Product Types" },
      { key: "defaultFulfillmentMethods", label: "Default fulfillment methods" },
      { key: "defaultRequiresBranches", label: "Default requires branches" },
      { key: "isActive", label: "Active" }
    ];
  }

  if (props.resource === "audit-logs") {
    return [
      { key: "createdAt", label: "Timestamp" },
      { key: "actorId", label: "Actor" },
      { key: "action", label: "Action" },
      { key: "auditDetails", label: "Details" },
      { key: "entityType", label: "Entity" },
      { key: "ipAddress", label: "IP Address" },
      { key: "userAgent", label: "Client" }
    ];
  }

  if (props.resource === "system-incidents") {
    return [
      { key: "createdAt", label: "Opened" },
      { key: "status", label: "Status" },
      { key: "statusCode", label: "Code" },
      { key: "method", label: "Method" },
      { key: "path", label: "Path" },
      { key: "message", label: "Message" },
      { key: "requestId", label: "Request ID" },
      { key: "resolvedAt", label: "Resolved" }
    ];
  }

  if (props.resource === "branches") {
    return [
      { key: "name", label: "Name" },
      { key: "location", label: "Location", format: "maps" as const },
      { key: "openingHours", label: "Opening Hours", format: "openingHours" as const },
      { key: "isActive", label: "Active" }
    ];
  }

  if (props.resource === "notifications") {
    return [
      { key: "createdAt", label: "Timestamp" },
      { key: "title", label: "Title" },
      { key: "body", label: "Body" },
      { key: "type", label: "Type" }
    ];
  }

  return undefined;
});

const load = async (query = searchQuery.value) => {
  searchQuery.value = query;
  loading.value = true;
  try {
    const endpoint = endpoints[props.resource]?.() ?? `/${props.resource}`;
    const params: Record<string, string | number> = props.resource === "analytics"
      ? (query ? { q: query } : {})
      : { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) };
    if (props.resource === "audit-logs") {
      if (auditFilters.value.action) params.action = auditFilters.value.action;
      if (auditFilters.value.actorRole) params.actorRole = auditFilters.value.actorRole;
      if (auditFilters.value.actorId) params.actorId = auditFilters.value.actorId;
      if (auditFilters.value.dateFrom) params.dateFrom = auditFilters.value.dateFrom;
      if (auditFilters.value.dateTo) params.dateTo = auditFilters.value.dateTo;
    }
    if (props.resource === "system-incidents" && incidentStatus.value) params.status = incidentStatus.value;
    const data = (await api.get(endpoint, { params })).data.data;
    rows.value = Array.isArray(data.items) ? data.items : Object.entries(data).map(([key, value]) => ({ key, value }));
    total.value = typeof data.total === "number" ? data.total : rows.value.length;
  } finally {
    loading.value = false;
  }
};

const searchRows = async (query = "") => {
  page.value = 1;
  await load(query);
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

const markNotificationRead = async (row: any) => {
  await api.patch(`/notifications/${row._id}/read`);
  await load();
};

const markAllNotificationsRead = async () => {
  await api.patch("/notifications/read-all");
  await load();
};

const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

const exportResource = async () => {
  const exportEndpoints: Record<string, string> = {
    "system-incidents": "/system-incidents/export",
    "audit-logs": "/audit-logs/export",
    reports: auth.isMerchant ? "/reports/merchant/export" : "/reports/admin/export",
    ratings: auth.isMerchant ? "/ratings/merchant/export" : "/ratings/admin/export"
  };
  const endpoint = exportEndpoints[props.resource];
  if (!endpoint) return;
  const params: Record<string, string> = {};
  if (searchQuery.value) params.q = searchQuery.value;
  if (props.resource === "system-incidents" && incidentStatus.value) params.status = incidentStatus.value;
  const response = await api.get(endpoint, { params, responseType: "blob" });
  downloadBlob(response.data, `${props.resource}.csv`);
};

const resolveIncident = async (row: any) => {
  await api.patch(`/system-incidents/${row._id}/resolve`);
  await load();
};

const reopenIncident = async (row: any) => {
  await api.patch(`/system-incidents/${row._id}/reopen`);
  await load();
};

const resetBranchForm = () => {
  editingBranchId.value = null;
  branchFormError.value = "";
  branchForm.name = "";
  branchForm.slug = "";
  branchForm.phone = "";
  branchForm.city = "";
  branchForm.area = "";
  branchForm.address = "";
  branchForm.longitude = 0;
  branchForm.latitude = 0;
  branchForm.fulfillmentMethods = [];
  branchForm.isActive = true;
};

const openCreateBranch = () => {
  resetBranchForm();
  showBranchForm.value = true;
};

const openEditBranch = (row: any) => {
  branchFormError.value = "";
  editingBranchId.value = row._id;
  branchForm.name = row.name ?? "";
  branchForm.slug = row.slug ?? "";
  branchForm.phone = row.phone ?? "";
  branchForm.city = row.city ?? "";
  branchForm.area = row.area ?? "";
  branchForm.address = row.address ?? "";
  branchForm.longitude = Number(row.location?.coordinates?.[0] ?? 0);
  branchForm.latitude = Number(row.location?.coordinates?.[1] ?? 0);
  branchForm.fulfillmentMethods = [...(row.fulfillmentMethods?.length ? row.fulfillmentMethods : [])];
  branchForm.isActive = row.isActive !== false;
  showBranchForm.value = true;
};

const updateBranchName = (event: Event) => {
  branchForm.name = (event.target as HTMLInputElement).value;
  branchForm.slug = slugFromText(branchForm.name);
};

const toggleBranchFulfillment = (method: string) => {
  branchForm.fulfillmentMethods = branchForm.fulfillmentMethods.includes(method)
    ? branchForm.fulfillmentMethods.filter((item) => item !== method)
    : [...branchForm.fulfillmentMethods, method];
};

const validateBranchForm = () => {
  if (branchForm.name.trim().length < 2) return "Name must be at least 2 characters.";
  if (branchForm.slug.trim().length < 2) return "Slug must be at least 2 characters.";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(branchForm.slug.trim())) return "Slug can only contain lowercase letters, numbers, and hyphens.";
  if (branchForm.phone.trim() && !branchPhoneValid.value) return "Enter a valid phone number.";
  if (!branchForm.city.trim()) return "City is required.";
  if (!branchForm.area.trim()) return "Area is required.";
  if (!branchForm.address.trim()) return "Street is required.";
  if (!Number.isFinite(Number(branchForm.longitude)) || Number(branchForm.longitude) === 0) return "Longitude is required.";
  if (!Number.isFinite(Number(branchForm.latitude)) || Number(branchForm.latitude) === 0) return "Latitude is required.";
  if (!branchForm.fulfillmentMethods.length) return "Select at least one fulfillment method.";
  return "";
};

const saveBranch = async () => {
  branchFormError.value = validateBranchForm();
  if (branchFormError.value) return;

  const payload = {
    name: branchForm.name.trim(),
    slug: branchForm.slug.trim(),
    phone: branchForm.phone.trim() || undefined,
    city: branchForm.city.trim() || undefined,
    area: branchForm.area.trim() || undefined,
    address: branchForm.address.trim() || undefined,
    location: { type: "Point", coordinates: [Number(branchForm.longitude), Number(branchForm.latitude)] },
    fulfillmentMethods: branchForm.fulfillmentMethods,
    isActive: branchForm.isActive
  };
  try {
    if (editingBranchId.value) await api.patch(`/branches/${editingBranchId.value}`, payload);
    else await api.post("/branches", payload);
    showBranchForm.value = false;
    editingBranchId.value = null;
    await load();
  } catch (error: any) {
    const details = error?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    branchFormError.value = String(firstDetail || error?.response?.data?.error?.message || error?.response?.data?.message || "Could not save branch.");
  }
};

const removeBranch = async (row: any) => {
  if (!window.confirm(`Delete branch "${row.name}"?`)) return;
  await api.delete(`/branches/${row._id}`);
  await load();
};

const handleNotificationChange = () => {
  if (props.resource === "notifications") load();
};

const loadAuditActions = async () => {
  auditActions.value = (await api.get("/audit-logs/actions")).data.data.sort();
};

const loadAuditActors = async (query = "") => {
  loadingAuditActors.value = true;
  try {
    auditActors.value = (await api.get("/users", { params: query ? { q: query } : undefined })).data.data.items;
  } finally {
    loadingAuditActors.value = false;
  }
};

const clearAuditFilters = async () => {
  auditFilters.value = { action: "", actorRole: "", actorId: "", dateFrom: "", dateTo: "" };
  await load();
};

onMounted(async () => {
  if (props.resource === "audit-logs") await Promise.all([loadAuditActions(), loadAuditActors()]);
  window.addEventListener("notifications:changed", handleNotificationChange);
  await load();
});
onBeforeUnmount(() => {
  window.removeEventListener("notifications:changed", handleNotificationChange);
});
watch(() => props.resource, async () => {
  page.value = 1;
  searchQuery.value = "";
  if (props.resource === "audit-logs") await Promise.all([loadAuditActions(), loadAuditActors()]);
  await load();
});
watch(auditFilters, async () => {
  if (props.resource !== "audit-logs") return;
  page.value = 1;
  await load();
}, { deep: true });

let auditActorSearchTimer: ReturnType<typeof setTimeout>;
const searchAuditActors = (query: string) => {
  clearTimeout(auditActorSearchTimer);
  auditActorSearchTimer = setTimeout(() => loadAuditActors(query.trim()), 600);
};
</script>

<template>
  <MerchantsTable v-if="resource === 'merchants'" title="Merchants" :rows="rows" :total="total" :page="page"
    :limit="limit" :loading="loading" @search="searchRows" @page-change="changePage" @limit-change="changeLimit" />
  <DataTable v-else :title="resource.replace('-', ' ')" :rows="rows" :total="total" :page="page" :limit="limit"
    :loading="loading" :columns="columns" @search="searchRows" @page-change="changePage" @limit-change="changeLimit">
    <template v-if="resource === 'audit-logs'" #filters>
      <div class="audit-filters">
        <CustomSelect v-model="auditFilters.action" :options="auditActionOptions" @change="load()" />
        <CustomSelect v-model="auditFilters.actorRole" :options="auditActorRoleOptions" @change="load()" />
        <Multiselect v-model="auditFilters.actorId" class="audit-actor-filter user-multiselect"
          :options="auditActorOptions" :searchable="true" :filter-results="false" :loading="loadingAuditActors"
          placeholder="All actors" no-results-text="No matching actors." no-options-text="No actors found."
          @open="loadAuditActors()" @search-change="searchAuditActors">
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
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none"
                  stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"
                  class="feather feather-check">
                  <path d="M20 6L9 17l-5-5"></path>
                </svg>
              </span>
            </span>
          </template>
          <template #singlelabel="{ value }">
            <span class="multiselect-single-label">
              <span class="multiselect-user-option compact">
                <span class="multiselect-user-main">
                  <div style="display:flex;align-items:baseline;gap:5px;">
                    <strong style="font-size:12px;">{{ value.label }}</strong>
                    <span class="multiselect-user-role" style="font-size:8px;">{{ value.role }}</span>
                  </div>
                  <small style="font-size:10px;">{{ value.contact }}</small>
                </span>
              </span>
            </span>
          </template>
        </Multiselect>
        <DatePickerField v-model="auditFilters.dateFrom" type="datetime-local" placeholder="From date" />
        <DatePickerField v-model="auditFilters.dateTo" type="datetime-local" placeholder="To date" />
        <button class="ghost dark" @click="clearAuditFilters">Clear</button>
      </div>
    </template>
    <template v-if="resource === 'system-incidents'" #filters>
      <div class="audit-filters">
        <CustomSelect v-model="incidentStatus" :options="[
          { value: '', label: 'All statuses' },
          { value: 'open', label: 'Open' },
          { value: 'resolved', label: 'Resolved' }
        ]" @change="load()" />
      </div>
    </template>
    <template v-if="resource === 'notifications' || resource === 'branches' || resource === 'system-incidents' || resource === 'audit-logs' || resource === 'reports' || resource === 'ratings'" #actions>
      <button v-if="['system-incidents', 'audit-logs', 'reports', 'ratings'].includes(resource)" class="ghost dark" @click="exportResource">Export CSV</button>
      <button v-if="resource === 'notifications'" @click="markAllNotificationsRead">Mark all read</button>
      <button v-if="resource === 'branches'" @click="openCreateBranch">Create branch</button>
    </template>
    <template v-if="resource === 'notifications' || resource === 'branches' || resource === 'system-incidents'" #rowActions="{ row }">
      <button v-if="resource === 'notifications' && !row.readAt" class="link-button"
        @click="markNotificationRead(row)">Mark read</button>
      <button v-if="resource === 'branches'" class="link-button" @click="openEditBranch(row)">Edit</button>
      <button v-if="resource === 'branches'" class="link-button danger-link" @click="removeBranch(row)">Delete</button>
      <button v-if="resource === 'system-incidents' && row.status === 'open'" class="link-button"
        @click="resolveIncident(row)">Resolve</button>
      <button v-if="resource === 'system-incidents' && row.status === 'resolved'" class="link-button"
        @click="reopenIncident(row)">Reopen</button>
    </template>
  </DataTable>

  <Transition name="sheet">
    <div v-if="showBranchForm" class="sheet-backdrop" @click.self="showBranchForm = false">
      <section class="bottom-sheet">
        <header class="sheet-head">
          <h1>{{ editingBranchId ? "Edit Branch" : "New Branch" }}</h1>
          <button class="ghost dark" @click="showBranchForm = false">Close</button>
        </header>

        <form class="sheet-form" novalidate @submit.prevent="saveBranch">
          <div class="flex" style="margin-bottom:20px;">
            <div class="entitiesDiv">
              <div class="entity">
                <label>Name</label>
                <input :value="branchForm.name" required @input="updateBranchName" />
              </div>
              <div class="entity">
                <label>Slug</label>
                <input v-model="branchForm.slug" required />
              </div>
              <div class="entity">
                <label>Phone</label>
                <PhoneInput v-model="branchForm.phone" v-model:is-valid="branchPhoneValid" />
              </div>
            </div>
          </div>

          <section class="pill-picker">
            <label>Fulfillment</label>
            <div class="pill-row">
              <button type="button" class="choice-pill"
                :class="{ selected: branchForm.fulfillmentMethods.includes('delivery') }"
                @click="toggleBranchFulfillment('delivery')">Delivery</button>
              <button type="button" class="choice-pill"
                :class="{ selected: branchForm.fulfillmentMethods.includes('pickup') }"
                @click="toggleBranchFulfillment('pickup')">Pickup</button>
            </div>
          </section>
          <label class="inline-check switch-check" for="branch-active">
            <span>Active</span>
            <input id="branch-active" v-model="branchForm.isActive" type="checkbox" />
            <span class="toggle" aria-hidden="true"></span>
          </label>

          <div class="variant-fields">
            <label>Address</label>
            <div style="flex: 1 1 0%; display: flex; gap: 10px; flex-direction: column;">
              <div style="display: flex; gap: 10px;">
                <label style="flex: 1 1 0%;">
                  <span style="display: block; margin-bottom: 5px;">City</span>
                  <input v-model="branchForm.city" />
                </label>
                <label style="flex: 1 1 0%;">
                  <span style="display: block; margin-bottom: 5px;">Area</span>
                  <input v-model="branchForm.area" />
                </label>
                <label style="flex: 1 1 0%;">
                  <span style="display: block; margin-bottom: 5px;">Street</span>
                  <input v-model="branchForm.address" />
                </label>
              </div>
              <div style="display: flex; gap: 10px;">
                <label style="flex: 1 1 0%;">
                  <span style="display: block; margin-bottom: 5px;">Longitude</span>
                  <input v-model.number="branchForm.longitude" type="number" step="any" />
                </label>
                <label style="flex: 1 1 0%;">
                  <span style="display: block; margin-bottom: 5px;">Latitude</span>
                  <input v-model.number="branchForm.latitude" type="number" step="any" />
                </label>
              </div>
            </div>
          </div>


          <p v-if="branchFormError" class="error">{{ branchFormError }}</p>

          <div class="sheet-actions">
            <button type="button" class="ghost dark" @click="showBranchForm = false">Cancel</button>
            <button>{{ editingBranchId ? "Save" : "Create" }}</button>
          </div>
        </form>
      </section>
    </div>
  </Transition>

</template>

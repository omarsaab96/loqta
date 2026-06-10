<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, reactive, watch, nextTick } from "vue";
import Multiselect from "@vueform/multiselect";
import "@vueform/multiselect/themes/default.css";
import { api } from "../api";
import { formatLocalDateTime, formatOpeningHours, mapsUrlFromLocation } from "../utils/format";
import { slugFromText } from "../utils/slug";
import PaginationBar from "./PaginationBar.vue";
import SkeletonLoader from "./SkeletonLoader.vue";
import lottie from "lottie-web";
import type { AnimationItem } from "lottie-web";
import loadingAnimation from "../assets/animations/empty.json";

type Merchant = {
  _id: string;
  name?: string;
  slug?: string;
  description?: string;
  status?: string;
  openingHours?: Array<{ day: string; isOpen?: boolean; openTime?: string; closeTime?: string }>;
  ownerUserId?: { _id?: string; name?: string; email?: string; phone?: string; role?: string; isActive?: boolean; createdAt?: string; lastLoginAt?: string };
  city?: string;
  area?: string;
  address?: string;
  requiresBranches?: boolean;
  fulfillmentMethods?: string[];
  currencies?: string[];
  location?: { coordinates?: number[] };
  verification?: { status?: string; documents?: string[]; nationalId?: string; businessRegistration?: string; commercialCircular?: string; taxNumber?: string };
  categoryId?: { _id?: string; name?: string; slug?: string };
};

const props = defineProps<{ title: string; rows: Merchant[]; total?: number; page?: number; limit?: number; loading?: boolean }>();
const emit = defineEmits<{ search: [query: string]; pageChange: [page: number]; limitChange: [limit: number] }>();
const search = ref("");
const selectedOwner = ref<Merchant["ownerUserId"] | null>(null);
const merchantTypes = ref<any[]>([]);
const currencies = ref<any[]>([]);
const owners = ref<any[]>([]);
const loadingOwners = ref(false);
const loadingSearch = ref(false);
const totalRows = computed(() => props.total ?? props.rows.length);
const currentPage = computed(() => Math.max(props.page ?? 1, 1));
const currentLimit = computed(() => props.limit ?? Math.max(props.rows.length, 1));
const showForm = ref(false);
const editingId = ref<string | null>(null);
const formError = ref("");
const form = reactive({
  ownerUserId: "",
  name: "",
  slug: "",
  description: "",
  categoryId: "",
  status: "pending",
  currencies: [] as string[],
  city: "",
  area: "",
  address: "",
  longitude: 0,
  latitude: 0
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
  () => [props.loading, props.rows.length],
  ([loading, rowCount]) => {
    if (!loading && rowCount === 0) {
      startLottie();
    } else {
      stopLottie();
    }
  },
  { immediate: true }
);

onBeforeUnmount(stopLottie);

let searchTimer: ReturnType<typeof setTimeout>;
watch(search, (query) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => emit("search", query.trim()), 600);
});

const documents = (merchant: Merchant) => [
  ...(merchant.verification?.documents ?? []),
  merchant.verification?.nationalId,
  merchant.verification?.businessRegistration,
  merchant.verification?.commercialCircular
].filter(Boolean) as string[];

const verificationStyle = (status = "not_submitted") => {
  if (status === "verified") return { background: "#e8f3ef", color: "#057a55" };
  if (status === "rejected") return { background: "#fef2f2", color: "#b42318" };
  if (status === "pending") return { background: "#fff7e6", color: "#b54708" };
  return { background: "#f4f6f8", color: "#667085" };
};

const merchantStatusStyle = (status = "pending") => {
  if (status === "approved") return { background: "#e8f3ef", color: "#057a55" };
  if (status === "rejected") return { background: "#fef2f2", color: "#b42318" };
  if (status === "suspended") return { background: "#f4f6f8", color: "#344054" };
  return { background: "#fff7e6", color: "#b54708" };
};

const ownerLabel = (owner: any) => [owner?.name, owner?.email ?? owner?.phone].filter(Boolean).join(" - ");
const ownerOptions = computed(() => owners.value.map((owner) => ({
  value: owner._id,
  label: owner.name || owner.email || owner.phone || "Unknown owner",
  contact: owner.email ?? owner.phone ?? "No contact",
  role: owner.role ?? "merchant"
})));
const selectedMerchantType = computed(() => merchantTypes.value.find((type) => type._id === form.categoryId));
const selectedRequiresBranches = computed(() => selectedMerchantType.value?.defaultRequiresBranches ?? false);
const showMerchantAddressFields = computed(() => Boolean(form.categoryId) && !selectedRequiresBranches.value);
const merchantStatusOptions = [
  { value: "pending", label: "pending" },
  { value: "approved", label: "approved" },
  { value: "rejected", label: "rejected" },
  { value: "suspended", label: "suspended" }
];

const loadOwners = async (query = "") => {
  loadingOwners.value = true;
  try {
    owners.value = (await api.get("/users", { params: { role: "merchant", ...(query ? { q: query } : {}) } })).data.data.items
      .filter((user: any) => user.isActive !== false);
  } finally {
    loadingOwners.value = false;
  }
};

const searchMerchants = async (query = "") => {
  loadingSearch.value = true;
  try {
    owners.value = (await api.get("/users", { params: { role: "merchant", ...(query ? { q: query } : {}) } })).data.data.items
      .filter((user: any) => user.isActive !== false);
  } finally {
    loadingSearch.value = false;
  }
};

const loadOptions = async () => {
  const [typesResponse, currenciesResponse] = await Promise.all([
    api.get("/merchant-types/active"),
    api.get("/currencies/active")
  ]);
  merchantTypes.value = typesResponse.data.data;
  currencies.value = currenciesResponse.data.data;
  await loadOwners();
};

const resetForm = () => {
  editingId.value = null;
  formError.value = "";
  form.ownerUserId = "";
  form.name = "";
  form.slug = "";
  form.description = "";
  form.categoryId = "";
  form.status = "pending";
  form.currencies = currencies.value.length ? [currencies.value[0].code] : ["IQD"];
  form.city = "";
  form.area = "";
  form.address = "";
  form.longitude = 0;
  form.latitude = 0;
};

const openCreate = async () => {
  await loadOptions();
  resetForm();
  showForm.value = true;
};

const openEdit = async (merchant: Merchant) => {
  resetForm();
  await loadOptions();
  editingId.value = merchant._id;
  form.ownerUserId = merchant.ownerUserId?._id ?? "";
  if (merchant.ownerUserId?._id && !owners.value.some((owner) => owner._id === merchant.ownerUserId?._id)) {
    owners.value = [...owners.value, merchant.ownerUserId];
  }
  form.name = merchant.name ?? "";
  form.slug = merchant.slug ?? "";
  form.description = merchant.description ?? "";
  form.categoryId = merchant.categoryId?._id ?? "";
  form.status = merchant.status ?? "pending";
  form.currencies = merchant.currencies?.length ? [...merchant.currencies] : (currencies.value.length ? [currencies.value[0].code] : ["IQD"]);
  form.city = merchant.city ?? "";
  form.area = merchant.area ?? "";
  form.address = merchant.address ?? "";
  form.longitude = merchant.location?.coordinates?.[0] ?? 0;
  form.latitude = merchant.location?.coordinates?.[1] ?? 0;
  showForm.value = true;
};

const updateName = (event: Event) => {
  form.name = (event.target as HTMLInputElement).value;
  form.slug = slugFromText(form.name);
};

const save = async () => {
  formError.value = "";
  if (form.name.trim().length < 2) {
    formError.value = "Name must be at least 2 characters.";
    return;
  }
  if (!form.ownerUserId) {
    formError.value = "Select a merchant owner.";
    return;
  }
  if (form.slug.trim().length < 2) {
    formError.value = "Slug must be at least 2 characters.";
    return;
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) {
    formError.value = "Slug can only contain lowercase letters, numbers, and hyphens.";
    return;
  }
  if (!form.categoryId) {
    formError.value = "Select a merchant type.";
    return;
  }
  if (!form.currencies.length) {
    formError.value = "Select at least one currency.";
    return;
  }

  const payload = {
    ownerUserId: form.ownerUserId,
    name: form.name.trim(),
    slug: form.slug.trim(),
    description: form.description.trim() || undefined,
    categoryId: form.categoryId || undefined,
    status: form.status,
    currencies: form.currencies,
    city: selectedRequiresBranches.value ? "" : form.city.trim() || undefined,
    area: selectedRequiresBranches.value ? "" : form.area.trim() || undefined,
    address: selectedRequiresBranches.value ? "" : form.address.trim() || undefined,
    location: selectedRequiresBranches.value ? undefined : { coordinates: [Number(form.longitude), Number(form.latitude)] }
  };

  try {
    if (editingId.value) await api.patch(`/merchants/${editingId.value}`, payload);
    else await api.post("/merchants", payload);
    showForm.value = false;
    resetForm();
    emit("search", search.value.trim());
  } catch (error: any) {
    const details = error?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    formError.value = String(firstDetail || error?.response?.data?.error?.message || error?.response?.data?.message || "Could not save merchant.");
  }
};

const toggleCurrency = (code: string) => {
  form.currencies = form.currencies.includes(code)
    ? form.currencies.filter((currency) => currency !== code)
    : [...form.currencies, code];
};

const chooseMerchantType = (id: string) => {
  formError.value = "";
  form.categoryId = id;
};

const chooseStatus = (status: string) => {
  formError.value = "";
  form.status = status;
};

const remove = async (merchant: Merchant) => {
  if (!window.confirm(`Delete merchant "${merchant.name}"?`)) return;
  await api.delete(`/merchants/${merchant._id}`);
  emit("search", search.value.trim());
};

const exportMerchants = async () => {
  const response = await api.get("/merchants/export", {
    params: search.value.trim() ? { q: search.value.trim() } : undefined,
    responseType: "blob"
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = "merchants.csv";
  link.click();
  URL.revokeObjectURL(url);
};

onMounted(loadOptions);

let ownerSearchTimer: ReturnType<typeof setTimeout>;
const searchOwners = (query: string) => {
  clearTimeout(ownerSearchTimer);
  ownerSearchTimer = setTimeout(() => searchMerchants(query.trim()), 600);
};
</script>

<template>
  <section class="flexContainer">
    <header class="page-head">
      <h1 style="display:flex;gap:15px;">
        {{ title }} <span class="title-count">{{ totalRows }}</span>
      </h1>
      <div class="page-actions">
        <button class="ghost dark" @click="exportMerchants">Export CSV</button>
        <button @click="openCreate">Create merchant</button>
      </div>
    </header>

    <div v-if="!loading" class="filters">
      <div class="search-wrap">
        <input v-model="search" class="search" placeholder="Search merchants" />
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
            <th>Slug</th>
            <th>Type</th>
            <th>Owner</th>
            <th>Currencies</th>
            <th>Opening Hours</th>
            <th>Location</th>
            <th>Status</th>
            <th>Verification</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="merchant in rows" :key="merchant._id">
            <td>{{ merchant.name }}</td>
            <td>{{ merchant.slug ?? "Not set" }}</td>
            <td>{{ merchant.categoryId?.name ?? "Uncategorized" }}</td>
            <td><button class="link-button" @click="selectedOwner = merchant.ownerUserId ?? null">{{
              merchant.ownerUserId?.name ?? "View owner" }}</button></td>
            <td>{{ merchant.currencies?.join(", ") || "Not set" }}</td>
            <td>{{ formatOpeningHours(merchant.openingHours) }}</td>
            <td>
              <span>{{ merchant.city }}, {{ merchant.area }}</span><br>
              <a class="link-button" v-if="mapsUrlFromLocation(merchant.location)"
                :href="mapsUrlFromLocation(merchant.location)" target="_blank" rel="noreferrer">Google Maps</a><span
                v-else>Not set</span>
            </td>
            <td>
              <span class="pill" :style="merchantStatusStyle(merchant.status)">
                {{ merchant.status ?? "pending" }}
              </span>
            </td>
            <td>
              <span class="pill" :style="verificationStyle(merchant.verification?.status)">
                {{ merchant.verification?.status ?? "not_submitted" }}
              </span>
              <span v-if="documents(merchant).length" class="doc-links">
                <a v-for="(doc, index) in documents(merchant)" :key="doc" :href="doc" target="_blank"
                  rel="noreferrer">Document {{ index + 1 }}</a>
              </span>
            </td>
            <td>
              <button class="link-button" @click="openEdit(merchant)">Edit</button>
              <button class="link-button danger-link" @click="remove(merchant)">Delete</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <PaginationBar :total="totalRows" :page="currentPage" :limit="currentLimit" :loading="loading"
      @page-change="emit('pageChange', $event)" @limit-change="emit('limitChange', $event)" />

    <div v-if="selectedOwner" class="modal-backdrop" @click.self="selectedOwner = null">
      <section class="modal">
        <header class="page-head">
          <h1>Owner Details</h1>
          <button class="ghost dark" @click="selectedOwner = null">Close</button>
        </header>
        <dl class="detail-list">
          <dt>Name</dt>
          <dd>{{ selectedOwner.name ?? "Not set" }}</dd>
          <dt>Email</dt>
          <dd>{{ selectedOwner.email ?? "Not set" }}</dd>
          <dt>Phone</dt>
          <dd>{{ selectedOwner.phone ?? "Not set" }}</dd>
          <dt>Type</dt>
          <dd>{{ selectedOwner.role ?? "Not set" }}</dd>
          <dt>Active</dt>
          <dd>{{ selectedOwner.isActive ? "Yes" : "No" }}</dd>
          <dt>Created</dt>
          <dd>{{ selectedOwner.createdAt ? formatLocalDateTime(selectedOwner.createdAt) : "Not set" }}</dd>
          <dt>Last Login</dt>
          <dd>{{ selectedOwner.lastLoginAt ? formatLocalDateTime(selectedOwner.lastLoginAt) : "Not set" }}</dd>
        </dl>
      </section>
    </div>
    <Transition name="sheet">
      <div v-if="showForm" class="sheet-backdrop" @click.self="showForm = false">
        <section class="bottom-sheet">
          <header class="sheet-head">
            <h1>{{ editingId ? "Edit Merchant" : "New Merchant" }}</h1>
            <button class="ghost dark" @click="showForm = false">Close</button>
          </header>

          <form class="sheet-form" novalidate @submit.prevent="save">
            <div class="flex" style="margin-bottom:20px;">
              <div class="leftDiv">
                <label>
                  <span style="margin-bottom:5px;display: block;">Owner</span>
                  <Multiselect v-model="form.ownerUserId" class="user-multiselect" :options="ownerOptions"
                    :searchable="true" :filter-results="false" :loading="loadingOwners" placeholder="Search owners"
                    no-results-text="No matching owners." no-options-text="No merchant owners found."
                    @open="loadOwners()" @search-change="searchOwners">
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
                </label>
              </div>

              <div class="rightDiv">
                <div class="entity">
                  <label>Name</label>
                  <input :value="form.name" placeholder="Merchant name" required @input="updateName" />
                </div>

                <div class="entity">
                  <label>Slug</label>
                  <input v-model="form.slug" placeholder="merchant-name" required />
                </div>

                <div class="entity">
                  <label>Description</label>
                  <textarea v-model="form.description" placeholder="Optional description"></textarea>
                </div>
              </div>
            </div>

            <div class="pill-picker">
              <label>Type</label>
              <div class="pill-row">
                <button v-for="type in merchantTypes" :key="type._id" type="button" class="choice-pill"
                  :class="{ selected: form.categoryId === type._id }" @click="chooseMerchantType(type._id)">
                  {{ type.name }}
                </button>
              </div>
            </div>

            <div class="pill-picker">
              <label>Status</label>
              <div class="pill-row">
                <button v-for="status in merchantStatusOptions" :key="status.value" type="button" class="choice-pill"
                  :class="{ selected: form.status === status.value }" @click="chooseStatus(status.value)">
                  {{ status.label }}
                </button>
              </div>
            </div>

            <div class="pill-picker"
              :style="{ borderBottom: !showMerchantAddressFields ? 'none' : '', paddingBottom: showMerchantAddressFields ? '15px' : '0' }">
              <label>Currencies</label>
              <div class="pill-row">
                <button v-for="currency in currencies" :key="currency.code" type="button" class="choice-pill"
                  :class="{ selected: form.currencies.includes(currency.code) }" @click="toggleCurrency(currency.code)">
                  {{ currency.code }}
                </button>
              </div>
            </div>

            <div v-if="showMerchantAddressFields" class="variant-fields">
              <label>Address</label>
              <div style="flex: 1; display: flex;gap:10px;flex-direction: column;">
                <div style="display:flex; gap:10px;">
                  <label style="flex:1">
                    <span style="display:block;margin-bottom:5px;">City</span>
                    <input v-model="form.city" placeholder="Baghdad" />
                  </label>

                  <label style="flex:1">
                    <span style="display:block;margin-bottom:5px;">Area</span>
                    <input v-model="form.area" placeholder="Karrada" />
                  </label>

                  <label style="flex:1">
                    <span style="display:block;margin-bottom:5px;">Street</span>
                    <input v-model="form.address" placeholder="Street #3" />
                  </label>
                </div>

                <div style="display:flex; gap:10px;">

                  <label style="flex:1">
                    <span style="display:block;margin-bottom:5px;">Longitude</span>
                    <input v-model.number="form.longitude" type="number" step="any" />
                  </label>

                  <label style="flex:1">
                    <span style="display:block;margin-bottom:5px;">Latitude</span>
                    <input v-model.number="form.latitude" type="number" step="any" />
                  </label>
                </div>
              </div>
            </div>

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

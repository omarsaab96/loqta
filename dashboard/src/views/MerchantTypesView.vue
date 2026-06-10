<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch, nextTick } from "vue";
import { api } from "../api";
import { formatTableValue } from "../utils/format";
import { slugFromText } from "../utils/slug";
import CustomSelect from "../components/CustomSelect.vue";
import PaginationBar from "../components/PaginationBar.vue";
import SkeletonLoader from "../components/SkeletonLoader.vue";
import lottie from "lottie-web";
import type { AnimationItem } from "lottie-web";
import loadingAnimation from "../assets/animations/empty.json";


type MerchantType = {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  defaultRequiresBranches: boolean;
  defaultFulfillmentMethods: string[];
  isActive: boolean;
};

const rows = ref<MerchantType[]>([]);
const total = ref(0);
const page = ref(1);
const limit = ref(20);
const loading = ref(true);
const loadingSearch = ref(false);
const search = ref("");
const filters = reactive({
  isActive: "",
  defaultRequiresBranches: "",
  fulfillmentMethod: ""
});
const statusFilterOptions = [
  { value: "", label: "Any status" },
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" }
];
const branchFilterOptions = [
  { value: "", label: "Any branch setting" },
  { value: "true", label: "Requires branches" },
  { value: "false", label: "No branches" }
];
const fulfillmentFilterOptions = [
  { value: "", label: "Any fulfillment" },
  { value: "delivery", label: "Delivery" },
  { value: "pickup", label: "Pickup" }
];
const showForm = ref(false);
const editingId = ref<string | null>(null);
const formError = ref("");
const form = reactive({
  name: "",
  slug: "",
  description: "",
  defaultRequiresBranches: false,
  defaultFulfillmentMethods: ["delivery"] as string[],
  isActive: true
});
let searchTimer: ReturnType<typeof setTimeout>;

const resetForm = () => {
  editingId.value = null;
  formError.value = "";
  form.name = "";
  form.slug = "";
  form.description = "";
  form.defaultRequiresBranches = false;
  form.defaultFulfillmentMethods = ["delivery"];
  form.isActive = true;
};

const load = async (query = search.value.trim()) => {
  loading.value = true;
  try {
    const params: Record<string, string | number> = { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) };
    if (filters.isActive) params.isActive = filters.isActive;
    if (filters.defaultRequiresBranches) params.defaultRequiresBranches = filters.defaultRequiresBranches;
    if (filters.fulfillmentMethod) params.fulfillmentMethod = filters.fulfillmentMethod;
    const { data } = await api.get("/merchant-types", { params });
    rows.value = data.data.items;
    total.value = data.data.total ?? rows.value.length;
  } finally {
    loading.value = false;
  }
};
const searchMerchantTypes = async (query = "") => {
  page.value = 1;
  loadingSearch.value = true;
  try {
    const params: Record<string, string | number> = { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) };
    if (filters.isActive) params.isActive = filters.isActive;
    if (filters.defaultRequiresBranches) params.defaultRequiresBranches = filters.defaultRequiresBranches;
    if (filters.fulfillmentMethod) params.fulfillmentMethod = filters.fulfillmentMethod;
    const { data } = await api.get("/merchant-types", { params });
    rows.value = data.data.items;
    total.value = data.data.total ?? rows.value.length;
  } finally {
    loadingSearch.value = false;
  }
};

const clearFilters = () => {
  filters.isActive = "";
  filters.defaultRequiresBranches = "";
  filters.fulfillmentMethod = "";
  page.value = 1;
  load(search.value.trim());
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

const openEdit = (row: MerchantType) => {
  formError.value = "";
  editingId.value = row._id;
  form.name = row.name ?? "";
  form.slug = row.slug ?? "";
  form.description = row.description ?? "";
  form.defaultRequiresBranches = Boolean(row.defaultRequiresBranches);
  form.defaultFulfillmentMethods = row.defaultFulfillmentMethods?.length ? [...row.defaultFulfillmentMethods] : ["delivery"];
  form.isActive = row.isActive !== false;
  showForm.value = true;
};

const updateName = (event: Event) => {
  form.name = (event.target as HTMLInputElement).value;
  form.slug = slugFromText(form.name);
};

const toggleFulfillment = (method: string) => {
  form.defaultFulfillmentMethods = form.defaultFulfillmentMethods.includes(method)
    ? form.defaultFulfillmentMethods.filter((item) => item !== method)
    : [...form.defaultFulfillmentMethods, method];
};

const validateForm = () => {
  const name = form.name.trim();
  const slug = form.slug.trim();
  if (name.length < 2) return "Name must be at least 2 characters.";
  if (slug.length < 2) return "Slug must be at least 2 characters.";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return "Slug can only contain lowercase letters, numbers, and hyphens.";
  if (!form.defaultFulfillmentMethods.length) return "Select at least one default fulfillment method.";

  const duplicate = rows.value.find((row) => row._id !== editingId.value && (row.name.trim().toLowerCase() === name.toLowerCase() || row.slug.trim().toLowerCase() === slug.toLowerCase()));
  if (duplicate?.name.trim().toLowerCase() === name.toLowerCase()) return "A merchant type with this name already exists.";
  if (duplicate?.slug.trim().toLowerCase() === slug.toLowerCase()) return "A merchant type with this slug already exists.";
  return "";
};

const save = async () => {
  formError.value = validateForm();
  if (formError.value) return;

  const payload = {
    name: form.name.trim(),
    slug: form.slug.trim(),
    description: form.description.trim(),
    defaultRequiresBranches: form.defaultRequiresBranches,
    defaultFulfillmentMethods: form.defaultFulfillmentMethods,
    isActive: form.isActive
  };
  try {
    if (editingId.value) await api.patch(`/merchant-types/${editingId.value}`, payload);
    else await api.post("/merchant-types", payload);
    showForm.value = false;
    resetForm();
    await load();
  } catch (error: any) {
    formError.value = error?.response?.data?.message ?? "Could not save merchant type.";
  }
};

const remove = async (row: MerchantType) => {
  if (!window.confirm(`Delete merchant type "${row.name}"?`)) return;
  await api.delete(`/merchant-types/${row._id}`);
  await load();
};

onMounted(load);
watch(search, (query) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => searchMerchantTypes(query.trim()), 600);
});
watch(filters, () => {
  page.value = 1;
  load(search.value.trim());
}, { deep: true });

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
</script>

<template>
  <section class="flexContainer">
    <header class="page-head">
      <h1>Merchant Types <span class="title-count">{{ total }}</span></h1>

      <button @click="openCreate">Create merchant type</button>
    </header>

    <div v-if="!loading" class="filters">
      <div class="search-wrap">
        <input v-model="search" class="search" placeholder="Search merchant types" />
        <div v-if="loadingSearch" class="searchSpinner"></div>
      </div>

      <div class="audit-filters">
        <CustomSelect v-model="filters.isActive" :options="statusFilterOptions" />
        <CustomSelect v-model="filters.defaultRequiresBranches" :options="branchFilterOptions" />
        <CustomSelect v-model="filters.fulfillmentMethod" :options="fulfillmentFilterOptions" />
        <button class="ghost dark" @click="clearFilters">Clear</button>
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
            <th>Allowed Product Types</th>
            <th>Default Fulfillment</th>
            <th>Requires Branches</th>
            <th>Active</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row._id">
            <td>{{ row.name }}</td>
            <td>{{ row.slug }}</td>
            <td>{{ formatTableValue((row as any).allowedProductTypes) }}</td>
            <td>{{ formatTableValue(row.defaultFulfillmentMethods) }}</td>
            <td>{{ row.defaultRequiresBranches }}</td>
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
            <h1>{{ editingId ? "Edit Merchant Type" : "New Merchant Type" }}</h1>
            <button class="ghost dark" @click="showForm = false">Close</button>
          </header>
          <form class="sheet-form" novalidate @submit.prevent="save">

            <div class="entitiesDiv">
              <div class="entity">
                <label for="name">Name</label>
                <input id="name" :value="form.name" placeholder="Cafe" @input="updateName" />
              </div>

              <div class="entity">
                <label for="slug">Slug</label>
                <input id="slug" v-model="form.slug" placeholder="cafe" />
              </div>

              <div class="entity">
                <label for="description">Description</label>
                <textarea id="description" v-model="form.description" placeholder="Optional description"></textarea>
              </div>
            </div>

            <div class="pill-picker">
              <label>Default Fulfillment</label>
              <div class="pill-row">
                <button type="button" class="choice-pill"
                  :class="{ selected: form.defaultFulfillmentMethods.includes('delivery') }"
                  @click="toggleFulfillment('delivery')">Delivery</button>
                <button type="button" class="choice-pill"
                  :class="{ selected: form.defaultFulfillmentMethods.includes('pickup') }"
                  @click="toggleFulfillment('pickup')">Pickup</button>
              </div>
            </div>

            <label class="inline-check switch-check" for="merchant-type-requires-branches">
              <span>Requires branches</span>
              <input id="merchant-type-requires-branches" v-model="form.defaultRequiresBranches" type="checkbox" />
              <span class="toggle" aria-hidden="true"></span>
            </label>

            <label class="inline-check switch-check" for="merchant-type-active">
              <span>Active</span>
              <input id="merchant-type-active" v-model="form.isActive" type="checkbox" />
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

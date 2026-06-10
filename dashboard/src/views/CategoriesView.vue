<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch, nextTick } from "vue";
import { api } from "../api";
import { slugFromText } from "../utils/slug";
import CustomSelect from "../components/CustomSelect.vue";
import PaginationBar from "../components/PaginationBar.vue";
import SkeletonLoader from "../components/SkeletonLoader.vue";
import lottie from "lottie-web";
import type { AnimationItem } from "lottie-web";
import loadingAnimation from "../assets/animations/empty.json";

const rows = ref<any[]>([]);
const total = ref(0);
const page = ref(1);
const limit = ref(20);
const productTypes = ref<any[]>([]);
const units = ref<any[]>([]);
const loading = ref(true);
const loadingSearch = ref(false);
const search = ref("");
const filters = reactive({
  productTypeId: "",
  isActive: "",
  allowedPortionUnit: ""
});
const showForm = ref(false);
const editingId = ref<string | null>(null);
const formError = ref("");
const form = reactive({
  name: "",
  slug: "",
  productTypeId: "",
  description: "",
  allowedPortionUnits: [] as string[],
  isActive: true,
  sortOrder: 0
});
const unitCodes = computed(() => units.value.map((unit) => unit.code));
const productTypeFilterOptions = computed(() => [
  { value: "", label: "Any product type" },
  ...productTypes.value.map((type) => ({ value: type._id, label: type.name }))
]);
const statusFilterOptions = [
  { value: "", label: "Any status" },
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" }
];
const unitFilterOptions = computed(() => [
  { value: "", label: "Any unit" },
  ...unitCodes.value.map((unit) => ({ value: unit, label: unit }))
]);
let searchTimer: ReturnType<typeof setTimeout>;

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

const load = async (query = search.value.trim()) => {
  loading.value = true;
  try {
    const params: Record<string, string | number> = { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) };
    if (filters.productTypeId) params.productTypeId = filters.productTypeId;
    if (filters.isActive) params.isActive = filters.isActive;
    if (filters.allowedPortionUnit) params.allowedPortionUnit = filters.allowedPortionUnit;
    const categoriesResponse = await api.get("/categories/admin", { params });
    rows.value = categoriesResponse.data.data.items;
    total.value = categoriesResponse.data.data.total ?? rows.value.length;
    productTypes.value = (await api.get("/product-types")).data.data.items;
    units.value = (await api.get("/units/active")).data.data;
  } finally {
    loading.value = false;
  }
};

const searchCategories = async (query = "") => {
  page.value = 1;
  loadingSearch.value = true;
  try {
    const params: Record<string, string | number> = { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) };
    if (filters.productTypeId) params.productTypeId = filters.productTypeId;
    if (filters.isActive) params.isActive = filters.isActive;
    if (filters.allowedPortionUnit) params.allowedPortionUnit = filters.allowedPortionUnit;
    const categoriesResponse = await api.get("/categories/admin", { params });
    rows.value = categoriesResponse.data.data.items;
    total.value = categoriesResponse.data.data.total ?? rows.value.length;
    productTypes.value = (await api.get("/product-types")).data.data.items;
    units.value = (await api.get("/units/active")).data.data;
  } finally {
    loadingSearch.value = false;
  }
};

const clearFilters = () => {
  filters.productTypeId = "";
  filters.isActive = "";
  filters.allowedPortionUnit = "";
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

const resetForm = () => {
  editingId.value = null;
  formError.value = "";
  form.name = "";
  form.slug = "";
  form.productTypeId = "";
  form.description = "";
  form.allowedPortionUnits = [];
  form.isActive = true;
  form.sortOrder = 0;
};

const openCreate = () => {
  resetForm();
  showForm.value = true;
};

const openEdit = (category: any) => {
  formError.value = "";
  editingId.value = category._id;
  form.name = category.name ?? "";
  form.slug = category.slug ?? "";
  form.productTypeId = category.productTypeId?._id ?? category.productTypeId ?? "";
  form.description = category.description ?? "";
  form.allowedPortionUnits = Array.isArray(category.allowedPortionUnits) ? [...category.allowedPortionUnits] : [];
  form.isActive = category.isActive !== false;
  form.sortOrder = Number(category.sortOrder ?? 0);
  showForm.value = true;
};

const updateName = (event: Event) => {
  form.name = (event.target as HTMLInputElement).value;
  form.slug = slugFromText(form.name);
};

const toggleFormUnit = (unit: string) => {
  form.allowedPortionUnits = form.allowedPortionUnits.includes(unit)
    ? form.allowedPortionUnits.filter((item) => item !== unit)
    : [...form.allowedPortionUnits, unit];
};

const validateForm = () => {
  if (!form.name.trim()) return "Name is required.";
  if (!form.slug.trim()) return "Slug is required.";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) return "Slug can only contain lowercase letters, numbers, and hyphens.";
  return "";
};

const save = async () => {
  formError.value = validateForm();
  if (formError.value) return;

  const payload = {
    name: form.name.trim(),
    slug: form.slug.trim(),
    productTypeId: form.productTypeId || undefined,
    description: form.description.trim(),
    allowedPortionUnits: form.allowedPortionUnits,
    isActive: form.isActive,
    sortOrder: form.sortOrder
  };
  try {
    if (editingId.value) await api.patch(`/categories/${editingId.value}`, payload);
    else await api.post("/categories", payload);
    showForm.value = false;
    resetForm();
    await load(search.value.trim());
  } catch (error: any) {
    const details = error?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    formError.value = String(firstDetail || error?.response?.data?.error?.message || error?.response?.data?.message || "Could not save category.");
  }
};

const remove = async (category: any) => {
  if (!window.confirm(`Delete product category "${category.name}"?`)) return;
  await api.delete(`/categories/${category._id}`);
  await load(search.value.trim());
};

const onSearch = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => searchCategories(search.value.trim()), 600);
};

onMounted(() => load());
watch(filters, () => {
  page.value = 1;
  load(search.value.trim());
}, { deep: true });
</script>

<template>
  <section class="flexContainer">
    <header class="page-head">
      <h1>Product Categories <span class="title-count">{{ total }}</span></h1>

      <button @click="openCreate">Create category</button>
    </header>

    <div v-if="!loading" class="filters">
      <div class="search-wrap">
        <input v-model="search" class="search" placeholder="Search categories" @input="onSearch" />
        <div v-if="loadingSearch" class="searchSpinner"></div>
      </div>

      <div class="audit-filters">
        <CustomSelect v-model="filters.productTypeId" :options="productTypeFilterOptions" />
        <CustomSelect v-model="filters.isActive" :options="statusFilterOptions" />
        <CustomSelect v-model="filters.allowedPortionUnit" :options="unitFilterOptions" />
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
            <th>Product Type</th>
            <th>Allowed Portion Units</th>
            <th>Active</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="category in rows" :key="category._id">
            <td>{{ category.name }}</td>
            <td>{{ category.productTypeId?.name ?? "Any" }}</td>
            <td>
              {{ category.allowedPortionUnits?.length ? category.allowedPortionUnits.join(", ") : "Any" }}
            </td>
            <td>{{ category.isActive }}</td>
            <td>
              <button class="link-button" @click="openEdit(category)">Edit</button>
              <button class="link-button danger-link" @click="remove(category)">Delete</button>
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
            <h1>{{ editingId ? "Edit Category" : "New Category" }}</h1>
            <button class="ghost dark" @click="showForm = false">Close</button>
          </header>

          <form class="sheet-form" novalidate @submit.prevent="save">
            <div class="flex" style="margin-bottom:20px;">
              <div class="entitiesDiv">
                <div class="entity">
                  <label>Name</label>
                  <input :value="form.name" placeholder="Drinks" required @input="updateName" />
                </div>

                <div class="entity">
                  <label>Slug</label>
                  <input v-model="form.slug" placeholder="drinks" required />
                </div>

                <div class="entity">
                  <label>Description</label>
                  <textarea v-model="form.description" placeholder="Optional description"></textarea>
                </div>

                <div class="entity">
                  <label>Sort Order</label>
                  <input v-model.number="form.sortOrder" type="number" />
                </div>
              </div>
            </div>

            <div class="pill-picker">
              <label>Product Type</label>
              <div class="pill-row">
                <button type="button" class="choice-pill" :class="{ selected: !form.productTypeId }"
                  @click="form.productTypeId = ''">Any</button>
                <button v-for="type in productTypes" :key="type._id" type="button" class="choice-pill"
                  :class="{ selected: form.productTypeId === type._id }" @click="form.productTypeId = type._id">
                  {{ type.name }}
                </button>
              </div>
            </div>

            <div class="pill-picker">
              <label>Allowed Units</label>
              <div class="pill-row">
                <button v-for="unit in unitCodes" :key="unit" type="button" class="choice-pill"
                  :class="{ selected: form.allowedPortionUnits.includes(unit) }" @click="toggleFormUnit(unit)">
                  {{ unit }}
                </button>
              </div>
            </div>

            <label class="inline-check switch-check" for="category-active">
              <span>Active</span>
              <input id="category-active" v-model="form.isActive" type="checkbox" />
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

<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import DataTable from "../components/DataTable.vue";
import { api } from "../api";

const rows = ref<any[]>([]);
const total = ref(0);
const page = ref(1);
const limit = ref(20);
const searchQuery = ref("");
const loading = ref(true);
const showForm = ref(false);
const editingId = ref<string | null>(null);
const formError = ref("");
const form = reactive({ code: "", name: "", symbol: "", rateToDefault: 1, isDefault: false, isActive: true, sortOrder: 0 });

const columns = [
  { key: "code", label: "Code" },
  { key: "name", label: "Name" },
  { key: "symbol", label: "Symbol" },
  { key: "rateToDefault", label: "Rate To Default" },
  { key: "isDefault", label: "Default" },
  { key: "sortOrder", label: "Sort Order" },
  { key: "isActive", label: "Active" }
];

const load = async (query = searchQuery.value) => {
  searchQuery.value = query;
  loading.value = true;
  try {
    const { data } = await api.get("/currencies", { params: { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) } });
    rows.value = data.data.items;
    total.value = data.data.total ?? rows.value.length;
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

const resetForm = () => {
  editingId.value = null;
  formError.value = "";
  form.code = "";
  form.name = "";
  form.symbol = "";
  form.rateToDefault = 1;
  form.isDefault = false;
  form.isActive = true;
  form.sortOrder = 0;
};

const openCreate = () => {
  resetForm();
  showForm.value = true;
};

const openEdit = (row: any) => {
  formError.value = "";
  editingId.value = row._id;
  form.code = row.code ?? "";
  form.name = row.name ?? "";
  form.symbol = row.symbol ?? "";
  form.rateToDefault = Number(row.rateToDefault ?? 1);
  form.isDefault = row.isDefault === true;
  form.isActive = row.isActive !== false;
  form.sortOrder = Number(row.sortOrder ?? 0);
  showForm.value = true;
};

const save = async () => {
  formError.value = "";
  if (form.code.trim().length < 2) {
    formError.value = "Code must be at least 2 characters.";
    return;
  }
  if (form.name.trim().length < 2) {
    formError.value = "Name must be at least 2 characters.";
    return;
  }
  if (Number(form.rateToDefault) <= 0) {
    formError.value = "Rate to default must be greater than 0.";
    return;
  }

  const payload = {
    code: form.code.trim().toUpperCase(),
    name: form.name.trim(),
    symbol: form.symbol.trim() || undefined,
    rateToDefault: Number(form.rateToDefault),
    isDefault: form.isDefault,
    isActive: form.isActive,
    sortOrder: form.sortOrder
  };
  try {
    if (editingId.value) await api.patch(`/currencies/${editingId.value}`, payload);
    else await api.post("/currencies", payload);
    showForm.value = false;
    resetForm();
    await load();
  } catch (error: any) {
    const details = error?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    formError.value = String(firstDetail || error?.response?.data?.error?.message || error?.response?.data?.message || "Could not save currency.");
  }
};

const remove = async (row: any) => {
  if (!window.confirm(`Delete currency "${row.code}"?`)) return;
  await api.delete(`/currencies/${row._id}`);
  await load();
};

onMounted(load);
</script>

<template>
  <!-- <section> -->
  <DataTable title="currencies" :rows="rows" :total="total" :page="page" :limit="limit" :loading="loading"
    :columns="columns" @search="searchRows" @page-change="changePage" @limit-change="changeLimit">
    <template #actions>
      <button @click="openCreate">Create currency</button>
    </template>
    <template #rowActions="{ row }">
      <button class="link-button" @click="openEdit(row)">Edit</button>
      <button class="link-button danger-link" @click="remove(row)">Delete</button>
    </template>
  </DataTable>

  <Transition name="sheet">
    <div v-if="showForm" class="sheet-backdrop" @click.self="showForm = false">
      <section class="bottom-sheet">
        <header class="sheet-head">
          <h1>{{ editingId ? "Edit Currency" : "New Currency" }}</h1>
          <button class="ghost dark" @click="showForm = false">Close</button>
        </header>

        <form class="sheet-form" novalidate @submit.prevent="save">
          <div class="flex" style="margin-bottom:20px;">
            <div class="entitiesDiv">
              <div class="entity">
                <label>Code</label>
                <input v-model="form.code" placeholder="USD" required />
              </div>
              <div class="entity">
                <label>Name</label>
                <input v-model="form.name" placeholder="United States Dollar" required />
              </div>
              <div class="entity">
                <label>Symbol</label>
                <input v-model="form.symbol" placeholder="USD" />
              </div>
              <div class="entity">
                <label>Rate To Default</label>
                <input v-model.number="form.rateToDefault" type="number" min="0" step="any" required />
              </div>
              <div class="entity">
                <label>Sort Order</label>
                <input v-model.number="form.sortOrder" type="number" />
              </div>
            </div>
          </div>

          <label class="inline-check switch-check" for="currency-default">
            <span>System default</span>
            <input id="currency-default" v-model="form.isDefault" type="checkbox" />
            <span class="toggle" aria-hidden="true"></span>
          </label>
          <label class="inline-check switch-check" for="currency-active">
            <span>Active</span>
            <input id="currency-active" v-model="form.isActive" type="checkbox" />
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

  <!-- </section> -->
</template>

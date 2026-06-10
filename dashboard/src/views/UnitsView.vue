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
const form = reactive({ name: "", code: "", isActive: true, sortOrder: 0 });

const columns = [
  { key: "name", label: "Name" },
  { key: "code", label: "Code" },
  { key: "sortOrder", label: "Sort Order" },
  { key: "isActive", label: "Active" }
];

const load = async (query = searchQuery.value) => {
  searchQuery.value = query;
  loading.value = true;
  try {
    const { data } = await api.get("/units", { params: { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) } });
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
  form.name = "";
  form.code = "";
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
  form.name = row.name ?? "";
  form.code = row.code ?? "";
  form.isActive = row.isActive !== false;
  form.sortOrder = Number(row.sortOrder ?? 0);
  showForm.value = true;
};

const validateForm = () => {
  if (form.name.trim().length < 2) return "Name must be at least 2 characters.";
  if (form.code.trim().length < 1) return "Code is required.";
  return "";
};

const save = async () => {
  formError.value = validateForm();
  if (formError.value) return;

  const payload = {
    name: form.name.trim(),
    code: form.code.trim(),
    isActive: form.isActive,
    sortOrder: form.sortOrder
  };
  try {
    if (editingId.value) await api.patch(`/units/${editingId.value}`, payload);
    else await api.post("/units", payload);
    showForm.value = false;
    resetForm();
    await load();
  } catch (error: any) {
    const details = error?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    formError.value = String(firstDetail || error?.response?.data?.error?.message || error?.response?.data?.message || "Could not save unit.");
  }
};

const remove = async (row: any) => {
  if (!window.confirm(`Delete unit "${row.code}"?`)) return;
  await api.delete(`/units/${row._id}`);
  await load();
};

onMounted(load);
</script>

<template>
  <!-- <section> -->
  <DataTable title="units" :rows="rows" :total="total" :page="page" :limit="limit" :loading="loading" :columns="columns"
    @search="searchRows" @page-change="changePage" @limit-change="changeLimit">
    <template #actions>
      <button @click="openCreate">Create unit</button>
    </template>
    <template #rowActions="{ row }">
      <button class="link-button" @click="openEdit(row)">Edit</button>
      <button class="link-button danger-link" @click="remove(row)">Delete</button>
    </template>
  </DataTable>

  <Transition name="sheet">
    <div v-if="showForm" class="modal-backdrop" @click.self="showForm = false">
      <section class="bottom-sheet">
        <header class="sheet-head">
          <h1>{{ editingId ? "Edit Unit" : "New Unit" }}</h1>
          <button class="ghost dark" @click="showForm = false">Close</button>
        </header>

        <form class="sheet-form" novalidate @submit.prevent="save">
          <div class="flex" style="margin-bottom:20px;">
            <div class="entitiesDiv">
              <div class="entity">
                <label>Name</label>
                <input v-model="form.name" placeholder="Milliliter" required />
              </div>

              <div class="entity">
                <label>Code</label>
                <input v-model="form.code" placeholder="ml" required />
              </div>

              <div class="entity">
                <label>Sort Order</label>
                <input v-model.number="form.sortOrder" type="number" />
              </div>
            </div>
          </div>

          <label class="inline-check switch-check" for="unit-active">
            <span>Active</span>
            <input id="unit-active" v-model="form.isActive" type="checkbox" />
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

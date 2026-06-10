<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { api } from "../api";
import DataTable from "../components/DataTable.vue";
import { slugFromText } from "../utils/slug";

type FieldType = "text" | "number" | "select" | "multi_select" | "boolean" | "date" | "textarea";
type ProductTypeField = {
  key: string;
  label: string;
  type: FieldType;
  optionsText: string;
  required: boolean;
  variantField: boolean;
};

const fieldTypes: FieldType[] = ["text", "number", "select", "multi_select", "boolean", "date", "textarea"];
const rows = ref<any[]>([]);
const total = ref(0);
const page = ref(1);
const limit = ref(20);
const searchQuery = ref("");
const loading = ref(true);
const showCreate = ref(false);
const showFieldTypePicker = ref(false);
const fieldTypePickerRoot = ref<HTMLElement | null>(null);
const editingId = ref<string | null>(null);
const formError = ref("");
const form = reactive({ name: "", slug: "", usesPortionUnits: false, isActive: true, fields: [] as ProductTypeField[] });
const portionFieldKeys = new Set(["portionValue", "portionUnit"]);
const portionUnitFields = [
  { key: "portionValue", label: "Portion Value", type: "number" as FieldType, options: [], required: true, variantField: true },
  { key: "portionUnit", label: "Portion Unit", type: "select" as FieldType, options: [], required: true, variantField: true }
];
const columns = [
  { key: "name", label: "Name" },
  { key: "slug", label: "Slug" },
  { key: "fields", label: "Fields", format: "fields" as const },
  { key: "isActive", label: "Active" }
];
const load = async (query = searchQuery.value) => {
  searchQuery.value = query;
  loading.value = true;
  try {
    const { data } = await api.get("/product-types", { params: { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) } });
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

const fieldTypeLabel = (type: FieldType) => type.replace("_", " ");
const keyFromLabel = (label: string) => {
  const words = label.trim().match(/[a-zA-Z0-9]+/g) ?? [];
  return words.map((word, index) => {
    const normalized = word.toLowerCase();
    return index === 0 ? normalized : normalized.charAt(0).toUpperCase() + normalized.slice(1);
  }).join("");
};

const updateFieldLabel = (field: ProductTypeField, event: Event) => {
  const label = (event.target as HTMLInputElement).value;
  field.label = label;
  field.key = keyFromLabel(label);
};

const newField = (type: FieldType): ProductTypeField => ({
  key: "",
  label: "",
  type,
  optionsText: "",
  required: false,
  variantField: false
});

const addField = (type: FieldType) => {
  form.fields.push(newField(type));
  showFieldTypePicker.value = false;
};

const removeField = (index: number) => {
  form.fields.splice(index, 1);
};

const resetForm = () => {
  editingId.value = null;
  formError.value = "";
  form.name = "";
  form.slug = "";
  form.usesPortionUnits = false;
  form.isActive = true;
  form.fields = [];
  showFieldTypePicker.value = false;
};

const openCreate = () => {
  resetForm();
  showCreate.value = true;
  showFieldTypePicker.value = false;
};

const openEdit = (row: any) => {
  formError.value = "";
  editingId.value = row._id;
  form.name = row.name ?? "";
  form.slug = row.slug ?? "";
  form.usesPortionUnits = (row.fields ?? []).some((field: any) => field.key === "portionUnit");
  form.isActive = row.isActive !== false;
  form.fields = (row.fields ?? []).filter((field: any) => !portionFieldKeys.has(field.key)).map((field: any) => ({
    key: field.key ?? "",
    label: field.label ?? "",
    type: field.type ?? "text",
    optionsText: (field.options ?? []).join(", "),
    required: Boolean(field.required),
    variantField: Boolean(field.variantField)
  }));
  showCreate.value = true;
};

const updateName = (event: Event) => {
  form.name = (event.target as HTMLInputElement).value;
  form.slug = slugFromText(form.name);
};

const validateForm = () => {
  if (form.name.trim().length < 2) return "Name must be at least 2 characters.";
  if (form.slug.trim().length < 2) return "Slug must be at least 2 characters.";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) return "Slug can only contain lowercase letters, numbers, and hyphens.";

  for (const [index, field] of form.fields.entries()) {
    if (field.label.trim().length < 1) return `Field ${index + 1} label is required.`;
    if (field.key.trim().length < 1) return `Field ${index + 1} key is required.`;
    if ((field.type === "select" || field.type === "multi_select") && !field.optionsText.split(",").some((option) => option.trim())) {
      return `Field ${index + 1} needs at least one option.`;
    }
  }

  return "";
};

const save = async () => {
  formError.value = validateForm();
  if (formError.value) return;

  const customFields = form.fields.map((field) => ({
    key: field.key.trim(),
    label: field.label.trim(),
    type: field.type,
    options: ["select", "multi_select"].includes(field.type)
      ? field.optionsText.split(",").map((option) => option.trim()).filter(Boolean)
      : [],
    required: field.required,
    variantField: field.variantField
  }));
  const fields = form.usesPortionUnits ? [...portionUnitFields, ...customFields] : customFields;
  const payload = { name: form.name.trim(), slug: form.slug.trim(), fields, isActive: form.isActive };
  try {
    if (editingId.value) await api.patch(`/product-types/${editingId.value}`, payload);
    else await api.post("/product-types", payload);
    resetForm();
    showCreate.value = false;
    await load();
  } catch (error: any) {
    const details = error?.response?.data?.error?.details?.fieldErrors;
    const firstDetail = details ? Object.values(details).flat().find(Boolean) : "";
    formError.value = String(firstDetail || error?.response?.data?.error?.message || error?.response?.data?.message || "Could not save product type.");
  }
};

const remove = async (row: any) => {
  if (!window.confirm(`Delete product type "${row.name}"?`)) return;
  await api.delete(`/product-types/${row._id}`);
  await load();
};
const closeFieldTypePickerOnOutsideClick = (event: PointerEvent) => {
  if (!showFieldTypePicker.value || fieldTypePickerRoot.value?.contains(event.target as Node)) return;
  showFieldTypePicker.value = false;
};
onMounted(() => {
  load();
  document.addEventListener("pointerdown", closeFieldTypePickerOnOutsideClick);
});
onBeforeUnmount(() => document.removeEventListener("pointerdown", closeFieldTypePickerOnOutsideClick));
</script>

<template>
  <!-- <section> -->
  <DataTable title="Product Types" :rows="rows" :total="total" :page="page" :limit="limit" :loading="loading"
    :columns="columns" @search="searchRows" @page-change="changePage" @limit-change="changeLimit">
    <template #actions>
      <button @click="openCreate">Create product type</button>
    </template>
    <template #rowActions="{ row }">
      <button class="link-button" @click="openEdit(row)">Edit</button>
      <button class="link-button danger-link" @click="remove(row)">Delete</button>
    </template>
  </DataTable>

  <Transition name="sheet">
    <div v-if="showCreate" class="sheet-backdrop" @click.self="showCreate = false">
      <section class="bottom-sheet">
        <header class="sheet-head">
          <h1>{{ editingId ? "Edit Product Type" : "New Product Type" }}</h1>
          <button class="ghost dark" @click="showCreate = false">Close</button>
        </header>

        <form class="sheet-form" novalidate @submit.prevent="save">
          <div class="flex" style="margin-bottom:20px;">
            <div class="leftDiv">
              <div class="customFieldBuilderContainer">

                <div class="fieldBuilderWrapHeader">
                  <div style="display:flex;align-items:center;gap:5px;">
                    <label>Custom Fields</label>
                    <span style="color:var(--mainRed)">{{ form.fields.length }}</span>
                  </div>
                  <div ref="fieldTypePickerRoot" class="customFieldTypePickerWrap">
                    <button type="button" class="addNewCustomFieldBtn" aria-label="Add custom field"
                      :aria-expanded="showFieldTypePicker" @click="showFieldTypePicker = !showFieldTypePicker"></button>
                    <div v-if="showFieldTypePicker" class="customFieldTypePicker">
                      <button v-for="type in fieldTypes" :key="type" type="button" @click="addField(type)">
                        {{ fieldTypeLabel(type) }}
                      </button>
                    </div>
                  </div>
                </div>

                <!-- <div class="product-card-grid-wrapper"> -->
                <div class="customFieldBuilderWrap">
                  <div v-for="(field, index) in form.fields" :key="index" class="field-builder">
                    <div class="field-builder-head">
                      <div style="display:flex;align-items: center;gap:5px;">
                        <strong>Field {{ index + 1 }}</strong>
                        <span style="font-size:10px;color:var(--mainRed);text-transform: capitalize;">{{
                          fieldTypeLabel(field.type) }}</span>
                        <span v-if="field.key" style="font-size:10px;color:var(--mainRed)">-</span>
                        <span v-if="field.key" v-text="field.key" style="font-size:10px;color:var(--mainRed)"></span>
                        <div>
                          <!-- <span>Key</span> -->
                          <!-- <input  placeholder="Key" readonly required /> -->
                          <!-- <span style="font-size:10px;color:var(--mainPurple)">Key: </span>
                        <span v-text="field.key" style="font-size:10px;color:var(--mainPurple)"></span> -->
                        </div>
                      </div>
                      <button type="button" class="customFieldBuilderRemoveBtn" @click="removeField(index)"></button>
                    </div>

                    <div class="field-builder-grid">
                      <label class="fieldBuilderEntity">
                        <span>Label</span>
                        <input :value="field.label" placeholder="Label" required
                          @input="updateFieldLabel(field, $event)" />
                      </label>

                      <label class="fieldBuilderEntity" v-if="field.type === 'select' || field.type === 'multi_select'">
                        <span>Options</span>
                        <input v-model="field.optionsText" placeholder="Small, Medium, Large" />
                      </label>

                      <div class="field-builder-switches">
                        <label class="inline-check switch-check" :for="`product-type-field-required-${index}`">
                          <span>Required</span>
                          <input :id="`product-type-field-required-${index}`" v-model="field.required"
                            type="checkbox" />
                          <span class="toggle" aria-hidden="true"></span>
                        </label>
                        <label class="inline-check switch-check" :for="`product-type-field-variant-${index}`">
                          <span>Inventory variant</span>
                          <input :id="`product-type-field-variant-${index}`" v-model="field.variantField"
                            type="checkbox" />
                          <span class="toggle" aria-hidden="true"></span>
                        </label>
                      </div>
                    </div>


                  </div>
                </div>
                <!-- </div> -->
              </div>
            </div>

            <div class="rightDiv">
              <div class="entity">
                <label for="name">Name</label>
                <input id="name" :value="form.name" placeholder="Name" required @input="updateName" />
              </div>

              <div class="entity">
                <label for="slug">Slug</label>
                <input id="slug" v-model="form.slug" placeholder="slug" required />
              </div>
            </div>
          </div>

          <div class="pill-picker">
            <label class="inline-check " for="product-type-uses-portion-units" style="padding:0;align-items: baseline;">
              <span>Uses portion units</span>
              <div class="switch-check" style="display: flex;flex-direction: column;gap:10px;">
                <p class="hint">
                  Adds portion value and portion unit fields. Units come from the selected category, or all active units
                  when the category has no unit limits.
                </p>
                <input id="product-type-uses-portion-units" v-model="form.usesPortionUnits" type="checkbox"
                  style="width:0" />
                <span class="toggle" aria-hidden="true" style="flex:0 0 22px;"></span>
              </div>

            </label>

          </div>

          <label class="inline-check switch-check" for="product-type-active">
            <span>Active</span>
            <input id="product-type-active" v-model="form.isActive" type="checkbox" style="width:0" />
            <span class="toggle" aria-hidden="true"></span>
          </label>

          <p v-if="formError" class="error">{{ formError }}</p>

          <div class="sheet-actions">
            <button type="button" class="ghost dark" @click="showCreate = false">Cancel</button>
            <button>{{ editingId ? "Save" : "Create" }}</button>
          </div>
        </form>
      </section>
    </div>
  </Transition>

  <!-- </section> -->
</template>

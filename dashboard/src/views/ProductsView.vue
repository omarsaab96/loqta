<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { api, apiOrigin } from "../api";
import DataTable from "../components/DataTable.vue";
import DatePickerField from "../components/DatePickerField.vue";
import { useAuthStore } from "../stores/auth";
import { slugFromText } from "../utils/slug";

type ProductField = {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "multi_select" | "boolean" | "date" | "textarea";
  options?: string[];
  required?: boolean;
  variantField?: boolean;
};
type ProductType = { _id: string; name: string; fields: ProductField[] };
type Category = { _id: string; name: string; productTypeId?: string | { _id?: string }; allowedPortionUnits?: string[] };

const auth = useAuthStore();
const rows = ref<any[]>([]);
const total = ref(0);
const page = ref(1);
const limit = ref(20);
const searchQuery = ref("");
const loading = ref(true);
const types = ref<ProductType[]>([]);
const categories = ref<Category[]>([]);
const units = ref<any[]>([]);
const showForm = ref(false);
const editingId = ref<string | null>(null);
const hydratingForm = ref(false);
const form = reactive({ name: "", slug: "", description: "", shortDescription: "", productTypeId: "", categoryId: "", status: "Published", isFeatured: false, coverImage: "", images: [] as string[], attributes: {} as Record<string, any> });
const uploadingImages = ref(false);
const isDraggingImages = ref(false);
const imageInput = ref<HTMLInputElement | null>(null);
const productStatuses = ["Published", "Draft", "Scheduled", "Expired", "Archived"];
const selectedType = computed(() => types.value.find((type) => type._id === form.productTypeId));
const selectedCategory = computed(() => categories.value.find((category) => category._id === form.categoryId));
const attributeFields = computed(() => (selectedType.value?.fields ?? []).filter((field) => !field.variantField));
const portionUnitField = computed(() => attributeFields.value.find((field) => field.key === "portionUnit"));
const portionUnitOptions = computed(() => {
  const allowed = selectedCategory.value?.allowedPortionUnits ?? [];
  return allowed.length ? allowed : units.value.map((unit) => unit.code);
});
const filteredCategories = computed(() => categories.value.filter((category) => {
  const productTypeId = typeof category.productTypeId === "object" ? category.productTypeId?._id : category.productTypeId;
  return !productTypeId || productTypeId === form.productTypeId;
}));
const offerColumns = [
  { key: "coverImage", label: "Cover", format: "image" as const },
  { key: "name", label: "Name" },
  { key: "slug", label: "Slug" },
  { key: "categoryId", label: "Category" },
  { key: "productTypeId", label: "Type" },
  { key: "attributes", label: "Attributes", format: "attributes" as const },
  { key: "isFeatured", label: "Featured" },
  { key: "status", label: "Status" }
];

const load = async (query = searchQuery.value) => {
  searchQuery.value = query;
  loading.value = true;
  try {
    const productsPath = auth.isAdmin ? "/products/admin" : "/products";
    const [productsResponse, typesResponse, categoriesResponse, unitsResponse] = await Promise.all([
      api.get(productsPath, { params: { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) } }),
      auth.isAdmin ? Promise.resolve({ data: { data: [] } }) : api.get("/product-types/merchant"),
      auth.isAdmin ? Promise.resolve({ data: { data: { items: [] } } }) : api.get("/categories"),
      auth.isAdmin ? Promise.resolve({ data: { data: [] } }) : api.get("/units/active")
    ]);
    rows.value = productsResponse.data.data.items;
    total.value = productsResponse.data.data.total ?? rows.value.length;
    types.value = typesResponse.data.data;
    categories.value = categoriesResponse.data.data.items;
    units.value = unitsResponse.data.data;
    if (form.productTypeId && !types.value.some((type) => type._id === form.productTypeId)) form.productTypeId = "";
    if (!form.productTypeId && types.value.length === 1) form.productTypeId = types.value[0]._id;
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

watch(() => form.productTypeId, () => {
  if (hydratingForm.value) return;
  if (form.categoryId && !filteredCategories.value.some((category) => category._id === form.categoryId)) form.categoryId = "";
  const nextAttributes: Record<string, any> = {};
  for (const field of attributeFields.value) {
    if (field.type === "multi_select") nextAttributes[field.key] = [];
    else if (field.type === "boolean") nextAttributes[field.key] = false;
    else nextAttributes[field.key] = "";
  }
  form.attributes = nextAttributes;
});

const resetForm = () => {
  editingId.value = null;
  form.name = "";
  form.slug = "";
  form.description = "";
  form.shortDescription = "";
  form.categoryId = "";
  form.status = "Published";
  form.isFeatured = false;
  form.coverImage = "";
  form.images = [];
  form.productTypeId = types.value.length === 1 ? types.value[0]._id : "";
  form.attributes = {};
};

const openCreate = () => {
  resetForm();
  if (!form.productTypeId && types.value.length === 1) form.productTypeId = types.value[0]._id;
  showForm.value = true;
};

const openEdit = (product: any) => {
  hydratingForm.value = true;
  editingId.value = product._id;
  form.name = product.name ?? "";
  form.slug = product.slug ?? "";
  form.description = product.description ?? "";
  form.shortDescription = product.shortDescription ?? "";
  form.productTypeId = product.productTypeId?._id ?? product.productTypeId ?? "";
  form.categoryId = product.categoryId?._id ?? product.categoryId ?? "";
  form.status = product.status ?? "Published";
  form.isFeatured = product.isFeatured === true;
  form.coverImage = product.coverImage ?? "";
  form.images = [...(product.images ?? [])];
  form.attributes = { ...(product.attributes ?? {}) };
  showForm.value = true;
  nextTick(() => {
    hydratingForm.value = false;
  });
};

const updateName = (event: Event) => {
  form.name = (event.target as HTMLInputElement).value;
  form.slug = slugFromText(form.name);
};

const toggleAttributeOption = (fieldKey: string, option: string) => {
  const selected = Array.isArray(form.attributes[fieldKey]) ? form.attributes[fieldKey] : [];
  form.attributes[fieldKey] = selected.includes(option)
    ? selected.filter((item: string) => item !== option)
    : [...selected, option];
};

const mediaUrl = (value: string) => {
  if (!value) return "";
  return value.startsWith("http://") || value.startsWith("https://") ? value : `${apiOrigin}${value.startsWith("/") ? "" : "/"}${value}`;
};

const uploadFiles = async (files: File[]) => {
  if (!files.length) return;
  uploadingImages.value = true;
  try {
    const uploadedUrls: string[] = [];
    for (const file of files) {
      const body = new FormData();
      body.append("file", file);
      body.append("purpose", "product_image");
      const { data } = await api.post("/uploads", body, { headers: { "Content-Type": "multipart/form-data" } });
      uploadedUrls.push(data.data.url);
    }
    form.images = [...form.images, ...uploadedUrls];
    if (!form.coverImage && uploadedUrls.length) form.coverImage = uploadedUrls[0];
  } finally {
    uploadingImages.value = false;
  }
};

const uploadProductImages = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  await uploadFiles(Array.from(input.files ?? []));
  input.value = "";
};

const dropProductImages = async (event: DragEvent) => {
  isDraggingImages.value = false;
  const files = Array.from(event.dataTransfer?.files ?? []).filter((file) => file.type.startsWith("image/"));
  await uploadFiles(files);
};

const removeImage = (image: string) => {
  form.images = form.images.filter((item) => item !== image);
  if (form.coverImage === image) form.coverImage = form.images[0] ?? "";
};

const save = async () => {
  if (editingId.value) await api.patch(`/products/${editingId.value}`, { ...form });
  else await api.post("/products", { ...form });
  resetForm();
  showForm.value = false;
  await load();
};

const remove = async (product: any) => {
  if (!window.confirm(`Delete product "${product.name}"?`)) return;
  await api.delete(`/products/${product._id}`);
  await load();
};
const exportProducts = async () => {
  const response = await api.get(auth.isAdmin ? "/products/admin/export" : "/products/export", {
    params: searchQuery.value ? { q: searchQuery.value } : undefined,
    responseType: "blob"
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = auth.isAdmin ? "products.csv" : "merchant-products.csv";
  link.click();
  URL.revokeObjectURL(url);
};
onMounted(load);
</script>

<template>
  <section class="flexContainer">
    <DataTable title="Products" :rows="rows" :total="total" :page="page" :limit="limit" :loading="loading"
      :columns="offerColumns" @search="searchRows" @page-change="changePage" @limit-change="changeLimit">
      <template #actions>
        <button class="ghost dark" @click="exportProducts">Export CSV</button>
        <button v-if="!auth.isAdmin" @click="openCreate">Create product</button>
      </template>
      <template v-if="!auth.isAdmin" #rowActions="{ row }">
        <button class="link-button" @click="openEdit(row)">Edit</button>
        <button class="link-button danger-link" @click="remove(row)">Delete</button>
      </template>
    </DataTable>

    <Transition name="sheet">
      <div v-if="showForm" class="sheet-backdrop" @click.self="showForm = false">
        <section class="bottom-sheet">
          <header class="sheet-head">
            <h1>{{ editingId ? "Edit Product" : "New Product" }}</h1>
            <button class="ghost dark" @click="showForm = false">Close</button>
          </header>

          <form class="sheet-form" @submit.prevent="save">
            <div class="flex" style="margin-bottom:20px;">
              <div class="leftDiv">
                <label>Images</label>
                <input ref="imageInput" class="sr-only" type="file" accept="image/jpeg,image/png,image/webp" multiple
                  :disabled="uploadingImages" @change="uploadProductImages" />
                <button type="button" class="image-dropbox" :class="{ dragging: isDraggingImages }"
                  :disabled="uploadingImages" @click="imageInput?.click()" @dragenter.prevent="isDraggingImages = true"
                  @dragover.prevent="isDraggingImages = true" @dragleave.prevent="isDraggingImages = false"
                  @drop.prevent="dropProductImages">
                  <div>
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#667085">
                      <path d="M5 20h14v-2H5v2zm7-18L5.33 8.67l1.41 1.41L11 5.83V16h2V5.83l4.26 4.25 1.41-1.41L12 2z" />
                    </svg>
                  </div>

                  <div>
                    <span class="title">{{ uploadingImages ? "Uploading images..." : "Drop product images here"
                    }}</span>
                    <span>or browse JPEG, PNG, or WebP files</span>
                  </div>
                </button>
                <div v-if="form.images.length" class="image-picker-grid">
                  <div v-for="image in form.images" :key="image" class="image-picker-item">
                    <img :src="mediaUrl(image)" alt="" />
                    <button type="button" class="image-picker-makeCover"
                      :class="{ selected: form.coverImage === image }" @click="form.coverImage = image">
                      <span>Cover</span>
                    </button>
                    <button type="button" class="image-picker-remove" @click="removeImage(image)">

                    </button>
                  </div>
                </div>
              </div>

              <div class="rightDiv">
                <div class="entity">
                  <label for="productName">Name</label>
                  <input :value="form.name" id="productName" placeholder="Product name" required @input="updateName" />
                </div>

                <div class="entity">
                  <label for="productSlug">Slug</label>
                  <input v-model="form.slug" id="productSlug" placeholder="product-name" required />
                </div>

                <div class="entity">
                  <label for="productShortDescription">Short Description</label>
                  <input v-model="form.shortDescription" id="productShortDescription"
                    placeholder="Brief product summary" />
                </div>

                <div class="entity">
                  <label for="productDescription">Description</label>
                  <textarea v-model="form.description" id="productDescription"
                    placeholder="Product description"></textarea>
                </div>
              </div>
            </div>

            <div class="pill-picker">
              <label>Type</label>
              <div class="pill-row">
                <button v-for="type in types" :key="type._id" type="button" class="choice-pill"
                  :class="{ selected: form.productTypeId === type._id }" @click="form.productTypeId = type._id">
                  {{ type.name }}
                </button>
              </div>
            </div>

            <div v-if="form.productTypeId && filteredCategories.length" class="pill-picker">
              <label>Category</label>
              <div class="pill-row">
                <button v-for="category in filteredCategories" :key="category._id" type="button" class="choice-pill"
                  :class="{ selected: form.categoryId === category._id }" @click="form.categoryId = category._id">
                  {{ category.name }}
                </button>
              </div>
            </div>

            <div class="pill-picker">
              <label>Status</label>
              <div class="pill-row">
                <button v-for="status in productStatuses" :key="status" type="button" class="choice-pill"
                  :class="{ selected: form.status === status }" @click="form.status = status">
                  {{ status.replace("_", " ") }}
                </button>
              </div>
            </div>

            <label class="inline-check switch-check" for="isFeatured">
              <span>Featured</span>
              <input v-model="form.isFeatured" type="checkbox" id="isFeatured" />
              <span class="toggle" aria-hidden="true"></span>
            </label>

            <div v-if="attributeFields.length" class="variant-fields">
              <label>Attributes</label>
              <div style="flex: 1; display: flex;gap:10px;flex-direction: column;">
                <template v-for="field in attributeFields" :key="field.key">
                  <div v-if="field.key === 'portionValue'" class="portion-fields">
                    <div class="field-label">
                      <label>{{ field.label }}</label>
                      <input v-model="form.attributes[field.key]" type="number" :placeholder="field.label"
                        :required="field.required" />
                    </div>
                    <div v-if="portionUnitField" class="field-label">
                      <label>{{ portionUnitField.label }}</label>
                      <div class="pill-row">
                        <button v-for="option in portionUnitOptions" :key="option" type="button" class="choice-pill addTopMargin"
                          :class="{ selected: form.attributes.portionUnit === option }"
                          @click="form.attributes.portionUnit = option">
                          {{ option }}
                        </button>
                      </div>
                    </div>
                  </div>

                  <template v-else-if="field.key === 'portionUnit'"></template>

                  <label v-else-if="field.type === 'boolean'" class="inline-check">
                    <input v-model="form.attributes[field.key]" type="checkbox" />
                    {{ field.label }}
                  </label>

                  <div v-else class="field-label">
                    <label>{{ field.label }}</label>
                    <textarea v-if="field.type === 'textarea'" v-model="form.attributes[field.key]"
                      :placeholder="field.label" :required="field.required"></textarea>
                    <div v-else-if="field.type === 'select'" class="pill-row">
                      <button v-for="option in field.options ?? []" :key="option" type="button" class="choice-pill"
                        :class="{ selected: form.attributes[field.key] === option }"
                        @click="form.attributes[field.key] = option">
                        {{ option }}
                      </button>
                    </div>
                    <div v-else-if="field.type === 'multi_select'" class="pill-row">
                      <button v-for="option in field.options ?? []" :key="option" type="button" class="choice-pill"
                        :class="{ selected: form.attributes[field.key]?.includes(option) }"
                        @click="toggleAttributeOption(field.key, option)">
                        {{ option }}
                      </button>
                    </div>
                    <DatePickerField v-else-if="field.type === 'date'" v-model="form.attributes[field.key]"
                      :placeholder="field.label" :required="field.required" />
                    <input v-else v-model="form.attributes[field.key]"
                      :type="field.type === 'number' ? 'number' : 'text'" :placeholder="field.label"
                      :required="field.required" />
                  </div>
                </template>
              </div>
            </div>

            <div class="sheet-actions">
              <button type="button" class="ghost dark" @click="showForm = false">Cancel</button>
              <button
                :disabled="!form.name || !form.productTypeId || (filteredCategories.length > 0 && !form.categoryId)">{{
                  editingId ? "Save" : "Create" }}</button>
            </div>
          </form>
        </section>
      </div>
    </Transition>
  </section>
</template>

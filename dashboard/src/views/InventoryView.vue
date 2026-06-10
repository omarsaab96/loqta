<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { api, apiOrigin } from "../api";
import CustomSelect from "../components/CustomSelect.vue";
import DatePickerField from "../components/DatePickerField.vue";
import DataTable from "../components/DataTable.vue";
import { useAuthStore } from "../stores/auth";
import { formatKeyValueList } from "../utils/format";

const auth = useAuthStore();
const rows = ref<any[]>([]);
const total = ref(0);
const page = ref(1);
const limit = ref(20);
const searchQuery = ref("");
const loading = ref(true);
const products = ref<any[]>([]);
const productPage = ref(1);
const productTotal = ref(0);
const productLimit = 20;
const branches = ref<any[]>([]);
const units = ref<any[]>([]);
const showForm = ref(false);
const editingId = ref<string | null>(null);
const productSearch = ref("");
const loadingProductSearch = ref(false);
const loadingMoreProducts = ref(false);
const form = reactive({
  productId: "",
  branchId: null as string | null,
  sku: "",
  originalPrice: 0,
  discountedPrice: 0,
  currency: "",
  quantityAvailable: 0,
  fulfillmentMethods: ["delivery"] as string[],
  status: "active",
  variant: {} as Record<string, any>
});

const hasMoreProducts = computed(() => products.value.length < productTotal.value);

let productSearchTimer: ReturnType<typeof setTimeout>;
watch(productSearch, () => {
  loadingProductSearch.value = true;
  clearTimeout(productSearchTimer);
  productSearchTimer = setTimeout(() => loadProducts({ reset: true }), 600);
});
const selectedProduct = computed(() => products.value.find((product) => product._id === form.productId));
const variantFields = computed(() => {
  const fields = selectedProduct.value?.productTypeId?.fields ?? [];
  return fields.filter((field: any) => field.variantField);
});
const portionUnitField = computed(() => variantFields.value.find((field: any) => field.key === "portionUnit"));
const portionUnitOptions = computed(() => {
  const allowed = selectedProduct.value?.categoryId?.allowedPortionUnits ?? [];
  return allowed.length ? allowed : units.value.map((unit) => unit.code);
});
const allowedFulfillmentMethods = computed(() => {
  const methods = auth.merchantProfile?.fulfillmentMethods ?? [];
  return methods.length ? methods : ["delivery"];
});
const allowedCurrencies = computed(() => {
  const currencies = auth.merchantProfile?.currencies ?? [];
  return currencies.length ? currencies : ["IQD"];
});
const currencyOptions = computed(() => allowedCurrencies.value.map((currency) => ({ value: currency, label: currency })));
const defaultFulfillmentMethods = () => [allowedFulfillmentMethods.value[0] ?? "delivery"];
const defaultCurrency = () => allowedCurrencies.value[0] ?? "IQD";

const columns = computed(() => {
  const baseColumns = [
    { key: "productId", label: "Product" },
    { key: "sku", label: "SKU" },
    { key: "discountedPrice", label: "Price", format: "price" as const },
    { key: "variant", label: "Variant", format: "attributes" as const },
    { key: "quantityAvailable", label: "Available" },
    { key: "quantityReserved", label: "Reserved" },
    { key: "quantitySold", label: "Sold" },
    { key: "status", label: "Status" }
  ];

  return auth.merchantProfile?.requiresBranches === true
    ? [{ key: "productId", label: "Product" }, { key: "branchId", label: "Branch" }, ...baseColumns.slice(1)]
    : baseColumns;
});

const load = async (query = searchQuery.value) => {
  searchQuery.value = query;
  loading.value = true;
  try {
    const { data } = await api.get("/inventory", { params: { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) } });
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

const loadProducts = async ({ reset = false } = {}) => {
  if (reset) {
    productPage.value = 1;
    productTotal.value = 0;
  }
  if (!reset && (loadingMoreProducts.value || loadingProductSearch.value || !hasMoreProducts.value)) return;
  if (!reset) loadingMoreProducts.value = true;
  try {
    const { data } = await api.get("/products", {
      params: {
        page: productPage.value,
        limit: productLimit,
        ...(productSearch.value.trim() ? { q: productSearch.value.trim() } : {})
      }
    });
    products.value = reset ? data.data.items : [...products.value, ...data.data.items];
    productTotal.value = data.data.total ?? products.value.length;
    productPage.value += 1;
  } finally {
    loadingProductSearch.value = false;
    loadingMoreProducts.value = false;
  }
};

const loadOptions = async () => {
  const [unitsResponse] = await Promise.all([
    api.get("/units/active")
  ]);
  units.value = unitsResponse.data.data;
  await loadProducts({ reset: true });
  if (auth.merchantProfile?.requiresBranches) branches.value = (await api.get("/branches")).data.data.items;
  if (auth.merchantProfile?.requiresBranches && !form.branchId && branches.value.length) form.branchId = branches.value[0]._id;
};

const resetForm = () => {
  editingId.value = null;
  form.productId = "";
  form.branchId = auth.merchantProfile?.requiresBranches && branches.value.length ? branches.value[0]._id : null;
  form.sku = "";
  form.originalPrice = 0;
  form.discountedPrice = 0;
  form.currency = defaultCurrency();
  form.quantityAvailable = 0;
  form.fulfillmentMethods = defaultFulfillmentMethods();
  form.status = "active";
  form.variant = {};
};

const openCreate = () => {
  resetForm();
  if (selectedProduct.value) resetVariant(selectedProduct.value);
  showForm.value = true;
};

const openEdit = (item: any) => {
  editingId.value = item._id;
  if (item.productId?._id && !products.value.some((product) => product._id === item.productId._id)) {
    products.value = [item.productId, ...products.value];
    productTotal.value += 1;
  }
  form.productId = item.productId?._id ?? item.productId ?? "";
  form.branchId = item.branchId?._id ?? item.branchId ?? null;
  form.sku = item.sku ?? "";
  form.originalPrice = Number(item.originalPrice ?? 0);
  form.discountedPrice = Number(item.discountedPrice ?? 0);
  form.currency = allowedCurrencies.value.includes(item.currency) ? item.currency : defaultCurrency();
  form.quantityAvailable = Number(item.quantityAvailable ?? 0);
  const existingMethods = (item.fulfillmentMethods ?? []).filter((method: string) => allowedFulfillmentMethods.value.includes(method));
  form.fulfillmentMethods = existingMethods.length ? existingMethods : defaultFulfillmentMethods();
  form.status = item.status ?? "active";
  form.variant = { ...(item.variant ?? {}) };
  showForm.value = true;
};

const resetVariant = (product = selectedProduct.value) => {
  const nextVariant: Record<string, any> = {};
  const fields = (product?.productTypeId?.fields ?? []).filter((field: any) => field.variantField);
  for (const field of fields) {
    if (field.type === "multi_select") nextVariant[field.key] = [];
    else if (field.type === "boolean") nextVariant[field.key] = false;
    else nextVariant[field.key] = "";
  }
  form.variant = nextVariant;
};

const selectProduct = (product: any) => {
  form.productId = product._id;
  resetVariant(product);
};

const handleProductScroll = (event: Event) => {
  const element = event.target as HTMLElement;
  if (element.scrollTop + element.clientHeight >= element.scrollHeight - 24) loadProducts();
};

const mediaUrl = (value: unknown) => {
  const url = String(value ?? "");
  if (!url) return "";
  return url.startsWith("http://") || url.startsWith("https://") ? url : `${apiOrigin}${url.startsWith("/") ? "" : "/"}${url}`;
};

const toggleFulfillment = (method: string) => {
  if (!allowedFulfillmentMethods.value.includes(method)) return;
  form.fulfillmentMethods = form.fulfillmentMethods.includes(method)
    ? form.fulfillmentMethods.filter((item) => item !== method)
    : [...form.fulfillmentMethods, method];
};

const toggleVariantOption = (fieldKey: string, option: string) => {
  const selected = Array.isArray(form.variant[fieldKey]) ? form.variant[fieldKey] : [];
  form.variant[fieldKey] = selected.includes(option)
    ? selected.filter((item: string) => item !== option)
    : [...selected, option];
};

const setVariantValue = (fieldKey: string, value: string) => {
  form.variant[fieldKey] = value;
};

const save = async () => {
  const payload = {
    ...form,
    branchId: auth.merchantProfile?.requiresBranches ? form.branchId : null,
    variant: form.variant
  };
  if (editingId.value) await api.patch(`/inventory/${editingId.value}`, payload);
  else await api.post("/inventory", payload);
  resetForm();
  showForm.value = false;
  await load();
};

const remove = async (item: any) => {
  const productName = item.productId?.name ?? item.sku ?? "this inventory item";
  if (!window.confirm(`Delete inventory item "${productName}"?`)) return;
  await api.delete(`/inventory/${item._id}`);
  await load();
};

const exportInventory = async () => {
  const response = await api.get("/inventory/export", {
    params: searchQuery.value ? { q: searchQuery.value } : undefined,
    responseType: "blob"
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = "inventory.csv";
  link.click();
  URL.revokeObjectURL(url);
};

onMounted(async () => {
  await Promise.all([load(), loadOptions()]);
});

onBeforeUnmount(() => clearTimeout(productSearchTimer));
</script>

<template>
  <section class="flexContainer">
    <DataTable title="inventory" :rows="rows" :total="total" :page="page" :limit="limit" :loading="loading"
      :columns="columns" @search="searchRows" @page-change="changePage" @limit-change="changeLimit">
      <template #actions>
        <button class="ghost dark" @click="exportInventory">Export CSV</button>
        <button @click="openCreate">Add item</button>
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
            <h1>{{ editingId ? "Edit Inventory Item" : "Add Inventory Item" }}</h1>
            <button class="ghost dark" @click="showForm = false">Close</button>
          </header>

          <form class="sheet-form" @submit.prevent="save">
            <div class="flex" style="margin-bottom:20px;">
              <div class="leftDiv">
                <div class="product-picker">
                  <label>Product</label>
                  <div class="product-card-grid-wrapper">
                    <div class="product-picker-search">
                      <input v-model="productSearch" class="search productGridSearch" placeholder="Search products" />
                      <div v-if="loadingProductSearch" class="searchSpinner"></div>
                    </div>

                    <div class="product-card-grid" @scroll="handleProductScroll">
                      <button v-for="product in products" :key="product._id" type="button" class="product-card"
                        :class="{ selected: form.productId === product._id }" @click="selectProduct(product)">
                        <div style="display:flex;align-items:flex-start;gap:10px">
                          <img v-if="product.coverImage" :src="mediaUrl(product.coverImage)" alt="" />
                          <span v-else class="product-card-empty">No image</span>
                          <div class="product-card-body">
                            <strong>
                              {{ product.name }}
                            </strong>

                            <small>
                              {{ product.productTypeId?.name ?? "No type" }} · {{ product.categoryId?.name ?? "No category"}}
                            </small>

                            <small style="text-transform: capitalize;color:var(--mainRed)">
                              {{ product.status }}
                            </small>
                          </div>
                        </div>
                        <span style="flex:0 0 100%; color:#a3a3a4;">
                          <small v-html="formatKeyValueList(product.attributes)"></small>
                        </span>
                      </button>
                      <p v-if="!products.length && !loadingProductSearch" class="hint" style="padding:2px;">No products
                        found.</p>
                      <p v-if="loadingMoreProducts" class="hint" style="padding:2px;">Loading more products...</p>
                    </div>
                  </div>
                </div>
              </div>
              
              <div class="rightDiv">
                <!-- <div class="rightDiv" style="padding:0;flex:1;"> -->
                  <div class="entity">
                    <label>SKU</label>
                    <input v-model="form.sku" placeholder="SKU" />
                  </div>

                  <div class="entity">
                    <label>Available Quantity</label>
                    <input v-model.number="form.quantityAvailable" type="number" min="0" placeholder="Available quantity"
                      required />
                  </div>
                <!-- </div> -->

                <div class="entity">
                  <label style="min-width:50px;">Price</label>
                  <div style="flex:1;display:flex;gap:10px;flex-wrap:wrap">
                    <div style="flex:1">
                      <label class="subLabel">Original</label>
                      <input v-model.number="form.originalPrice" type="number" min="0" placeholder="Original price"
                        required />
                    </div>
                    <div style="flex:1">
                      <label class="subLabel">Discounted</label>
                      <input v-model.number="form.discountedPrice" type="number" min="0" placeholder="Discounted price"
                        required />
                    </div>
                    <div style="flex:1">
                      <label class="subLabel">Currency</label>
                      <CustomSelect v-model="form.currency" :options="currencyOptions" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div v-if="auth.merchantProfile?.requiresBranches" class="pill-picker">
              <label>Branch</label>
              <div class="pill-row">
                <button v-for="branch in branches" :key="branch._id" type="button" class="choice-pill"
                  :class="{ selected: form.branchId === branch._id }" @click="form.branchId = branch._id">
                  {{ branch.name }}
                </button>
              </div>
            </div>

            <div class="pill-picker">
              <label>Status</label>
              <div class="pill-row">
                <button type="button" class="choice-pill" :class="{ selected: form.status === 'active' }"
                  @click="form.status = 'active'">Active</button>
                <button type="button" class="choice-pill" :class="{ selected: form.status === 'inactive' }"
                  @click="form.status = 'inactive'">Inactive</button>
                <button type="button" class="choice-pill" :class="{ selected: form.status === 'out_of_stock' }"
                  @click="form.status = 'out_of_stock'">Out of stock</button>
                <button type="button" class="choice-pill" :class="{ selected: form.status === 'expired' }"
                  @click="form.status = 'expired'">Expired</button>
              </div>
            </div>

            <div class="pill-picker">
              <label>Fulfillment</label>
              <div class="pill-row">
                <button v-for="method in allowedFulfillmentMethods" :key="method" type="button" class="choice-pill"
                  :class="{ selected: form.fulfillmentMethods.includes(method) }" @click="toggleFulfillment(method)">{{
                    method }}</button>
              </div>
            </div>

            <div v-if="selectedProduct && variantFields.length" class="variant-fields">
              <label>Variant</label>
              <div style="flex: 1; display: flex;gap:10px;flex-direction: column;">
                <template v-for="field in variantFields" :key="field.key">
                  <div v-if="field.key === 'portionValue'" class="portion-fields">
                    <div class="field-label">
                      <label>{{ field.label }}</label>
                      <input v-model="form.variant[field.key]" type="number" :placeholder="field.label" />
                    </div>
                    <div v-if="portionUnitField" class="field-label">
                      <label>{{ portionUnitField.label }}</label>
                      <div class="pill-row">
                        <button v-for="option in portionUnitOptions" :key="option" type="button"
                          class="choice-pill addTopMargin" :class="{ selected: form.variant.portionUnit === option }"
                          @click="setVariantValue('portionUnit', option)">
                          {{ option }}
                        </button>
                      </div>
                    </div>
                  </div>

                  <template v-else-if="field.key === 'portionUnit'"></template>

                  <label v-else-if="field.type === 'boolean'" class="inline-check">
                    <input v-model="form.variant[field.key]" type="checkbox" />
                    {{ field.label }}
                  </label>

                  <div v-else class="field-label">
                    <label>{{ field.label }}</label>
                    <textarea v-if="field.type === 'textarea'" v-model="form.variant[field.key]"
                      :placeholder="field.label"></textarea>
                    <div v-else-if="field.type === 'select'" class="pill-row">
                      <button v-for="option in field.options" :key="option" type="button" class="choice-pill"
                        :class="{ selected: form.variant[field.key] === option }"
                        @click="setVariantValue(field.key, option)">
                        {{ option }}
                      </button>
                    </div>
                    <div v-else-if="field.type === 'multi_select'" class="pill-row">
                      <button v-for="option in field.options" :key="option" type="button" class="choice-pill"
                        :class="{ selected: form.variant[field.key]?.includes(option) }"
                        @click="toggleVariantOption(field.key, option)">
                        {{ option }}
                      </button>
                    </div>
                    <DatePickerField v-else-if="field.type === 'date'" v-model="form.variant[field.key]"
                      :placeholder="field.label" />
                    <input v-else v-model="form.variant[field.key]" :type="field.type === 'number' ? 'number' : 'text'"
                      :placeholder="field.label" />
                  </div>
                </template>
              </div>
            </div>

            <div class="sheet-actions">
              <button type="button" class="ghost dark" @click="showForm = false">Cancel</button>
              <button
                :disabled="!form.productId || !form.fulfillmentMethods.length || (auth.merchantProfile?.requiresBranches && !form.branchId)">{{
                  editingId ? "Save" : "Add item" }}</button>
            </div>
          </form>
        </section>
      </div>
    </Transition>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "../api";
import { useAuthStore } from "../stores/auth";
import DataTable from "../components/DataTable.vue";

const auth = useAuthStore();
const rows = ref<any[]>([]);
const total = ref(0);
const page = ref(1);
const limit = ref(20);
const searchQuery = ref("");
const loading = ref(true);
const load = async (query = searchQuery.value) => {
  searchQuery.value = query;
  loading.value = true;
  try {
    const { data } = await api.get(auth.isMerchant ? "/orders/merchant" : "/orders/admin", {
      params: { page: page.value, limit: limit.value, ...(query ? { q: query } : {}) }
    });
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
const exportOrders = async () => {
  const endpoint = auth.isMerchant ? "/orders/merchant/export" : "/orders/admin/export";
  const response = await api.get(endpoint, {
    params: searchQuery.value ? { q: searchQuery.value } : undefined,
    responseType: "blob"
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = auth.isMerchant ? "merchant-orders.csv" : "orders.csv";
  link.click();
  URL.revokeObjectURL(url);
};
onMounted(() => load());
</script>

<template>
  <DataTable title="orders" :rows="rows" :total="total" :page="page" :limit="limit" :loading="loading"
    @search="searchRows" @page-change="changePage" @limit-change="changeLimit">
    <template #actions>
      <button class="ghost dark" @click="exportOrders">Export CSV</button>
    </template>
  </DataTable>
</template>

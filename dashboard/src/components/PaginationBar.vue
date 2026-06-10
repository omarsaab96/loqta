<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import CustomSelect from "./CustomSelect.vue";

const props = defineProps<{
  total: number;
  page: number;
  limit: number;
  loading?: boolean;
}>();

const emit = defineEmits<{ pageChange: [page: number]; limitChange: [limit: number] }>();

const pickerOpen = ref(false);
const pickerRoot = ref<HTMLElement | null>(null);
const pageInputRef = ref<HTMLInputElement | null>(null);
const pageInput = ref(String(props.page));
const pageError = ref("");

const totalPages = computed(() => Math.max(Math.ceil(props.total / props.limit), 1));
const pageStart = computed(() => props.total ? ((props.page - 1) * props.limit) + 1 : 0);
const pageEnd = computed(() => Math.min(props.page * props.limit, props.total));
const limitOptions = [
  { value: 10, label: "10 / page" },
  { value: 20, label: "20 / page" },
  { value: 50, label: "50 / page" },
  { value: 100, label: "100 / page" }
];

watch(() => props.page, (page) => {
  pageInput.value = String(page);
  pageError.value = "";
});

const openPicker = async () => {
  pageInput.value = String(props.page);
  pageError.value = "";
  pickerOpen.value = !pickerOpen.value;
  if (!pickerOpen.value) return;
  await nextTick();
  pageInputRef.value?.focus();
  pageInputRef.value?.select();
};

const closePicker = () => {
  pickerOpen.value = false;
  pageError.value = "";
};

const handleOutsideClick = (event: PointerEvent) => {
  if (!pickerOpen.value || pickerRoot.value?.contains(event.target as Node)) return;
  closePicker();
};

const goToPage = () => {
  const nextPage = Number(pageInput.value);
  if (!Number.isInteger(nextPage) || nextPage < 1 || nextPage > totalPages.value) {
    pageError.value = `Enter a page from 1 to ${totalPages.value}.`;
    nextTick(() => {
      pageInputRef.value?.focus();
      pageInputRef.value?.select();
    });
    return;
  }

  pickerOpen.value = false;
  pageError.value = "";
  if (nextPage !== props.page) emit("pageChange", nextPage);
};

onMounted(() => document.addEventListener("pointerdown", handleOutsideClick));
onBeforeUnmount(() => document.removeEventListener("pointerdown", handleOutsideClick));
</script>

<template>
  <div v-if="total > 0" class="pagination-bar">
    <span>{{ pageStart }}-{{ pageEnd }} of {{ total }}</span>
    <div class="pagination-controls">
      <span v-if="loading" class="pagination-spinner" aria-label="Loading page"></span>
      <CustomSelect :model-value="limit" :options="limitOptions" placement="top"
        @change="emit('limitChange', Number($event))" />
      <button class="ghost dark" :disabled="page <= 1 || loading"
        @click="emit('pageChange', page - 1)">Previous</button>
      <div ref="pickerRoot" class="page-picker">
        <button type="button" class="page-picker-trigger" :disabled="loading" @click="openPicker">
          Page {{ page }} of {{ totalPages }}
        </button>
        <div v-if="pickerOpen" class="page-picker-popover">
          <!-- <div class="page-picker-header"> -->
            <!-- <span>Page number</span> -->

          <!-- </div> -->
          <div class="page-picker-body">
            <button type="button" class="page-picker-close" aria-label="Close page picker" @click="closePicker"></button>
            <input ref="pageInputRef" :class="{ error: pageError }" v-model="pageInput" type="number" min="1"
              :max="totalPages" @keydown.enter.prevent="goToPage" @keydown.esc.prevent="closePicker" />
            <!-- <p v-if="pageError" class="error">{{ pageError }}</p> -->
            <button type="button" class="page-picker-go" @click="goToPage"></button>
              
          </div>
        </div>
      </div>
      <button class="ghost dark" :disabled="page >= totalPages || loading"
        @click="emit('pageChange', page + 1)">Next</button>
    </div>
  </div>
</template>

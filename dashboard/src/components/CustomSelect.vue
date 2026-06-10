<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

type SelectValue = string | number;
type SelectOption = {
  value: SelectValue;
  label: string;
};

const props = defineProps<{
  modelValue: SelectValue;
  options: SelectOption[];
  placeholder?: string;
  placement?: "bottom" | "top";
}>();

const emit = defineEmits<{
  "update:modelValue": [value: SelectValue];
  change: [value: SelectValue];
}>();

const selectId = crypto.randomUUID();
const open = ref(false);
const trigger = ref<HTMLButtonElement | null>(null);
const selected = computed(() => props.options.find((option) => option.value === props.modelValue));
const displayLabel = computed(() => selected.value?.label ?? props.placeholder ?? "Select");

const close = () => {
  open.value = false;
  document.removeEventListener("click", onDocumentClick);
};

const selectOption = (value: SelectValue) => {
  emit("update:modelValue", value);
  emit("change", value);
  close();
  trigger.value?.focus();
};

const onDocumentClick = (event: MouseEvent) => {
  const target = event.target as HTMLElement | null;
  if (!target?.closest(".custom-select")) close();
};

const onSelectOpen = (event: Event) => {
  const openedId = (event as CustomEvent<string>).detail;
  if (openedId !== selectId) close();
};

const toggle = () => {
  open.value = !open.value;
  if (open.value) {
    window.dispatchEvent(new CustomEvent("custom-select-open", { detail: selectId }));
    window.setTimeout(() => document.addEventListener("click", onDocumentClick), 0);
  } else {
    document.removeEventListener("click", onDocumentClick);
  }
};

onMounted(() => window.addEventListener("custom-select-open", onSelectOpen));
onBeforeUnmount(() => {
  document.removeEventListener("click", onDocumentClick);
  window.removeEventListener("custom-select-open", onSelectOpen);
});
</script>

<template>
  <div class="custom-select" :class="[{ open }, `placement-${placement ?? 'bottom'}`]">
    <button ref="trigger" type="button" class="custom-select-trigger" :aria-expanded="open" @click="toggle">
      <span>{{ displayLabel }}</span>
    </button>
    <div v-if="open" class="custom-select-menu">
      <button v-for="option in options" :key="String(option.value)" type="button" class="custom-select-option"
        :class="{ selected: option.value === modelValue }" @click="selectOption(option.value)">
        {{ option.label }}
      </button>
    </div>
  </div>
</template>

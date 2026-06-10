<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

const props = defineProps<{
  modelValue: string;
  type?: "date" | "datetime-local";
  placeholder?: string;
  required?: boolean;
}>();

const emit = defineEmits<{ "update:modelValue": [value: string] }>();

const pickerType = computed(() => props.type ?? "date");
const root = ref<HTMLElement | null>(null);
const open = ref(false);
const today = new Date();
const viewYear = ref(today.getFullYear());
const viewMonth = ref(today.getMonth());
const time = ref("00:00");

const pad = (value: number) => String(value).padStart(2, "0");
const toDateValue = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const toDateTimeValue = (date: Date, nextTime = time.value) => `${toDateValue(date)}T${nextTime}`;

const selectedDate = computed(() => {
  if (!props.modelValue) return null;
  const date = new Date(props.modelValue);
  return Number.isNaN(date.getTime()) ? null : date;
});

const displayValue = computed(() => {
  if (!props.modelValue) return "";
  const date = selectedDate.value;
  if (!date) return props.modelValue;

  if (pickerType.value === "datetime-local") {
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }

  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit"
  }).format(date);
});

const monthLabel = computed(() => new Intl.DateTimeFormat(undefined, {
  month: "long",
  year: "numeric"
}).format(new Date(viewYear.value, viewMonth.value, 1)));

const weekdays = computed(() => {
  const start = new Date(2024, 0, 7);
  return Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(undefined, {
    weekday: "short"
  }).format(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)));
});

const calendarDays = computed(() => {
  const firstDay = new Date(viewYear.value, viewMonth.value, 1);
  const startOffset = firstDay.getDay();
  const start = new Date(viewYear.value, viewMonth.value, 1 - startOffset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    return {
      date,
      value: toDateValue(date),
      label: date.getDate(),
      muted: date.getMonth() !== viewMonth.value,
      today: toDateValue(date) === toDateValue(today),
      selected: selectedDate.value ? toDateValue(date) === toDateValue(selectedDate.value) : false
    };
  });
});

const syncFromValue = () => {
  const date = selectedDate.value;
  if (!date) return;
  viewYear.value = date.getFullYear();
  viewMonth.value = date.getMonth();
  time.value = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

watch(() => props.modelValue, syncFromValue, { immediate: true });

const toggleOpen = () => {
  syncFromValue();
  open.value = !open.value;
};

const moveMonth = (offset: number) => {
  const next = new Date(viewYear.value, viewMonth.value + offset, 1);
  viewYear.value = next.getFullYear();
  viewMonth.value = next.getMonth();
};

const selectDay = (date: Date) => {
  emit("update:modelValue", pickerType.value === "datetime-local" ? toDateTimeValue(date) : toDateValue(date));
  if (pickerType.value === "date") open.value = false;
};

const updateTime = (nextTime: string) => {
  time.value = nextTime;
  const date = selectedDate.value ?? new Date(viewYear.value, viewMonth.value, today.getDate());
  emit("update:modelValue", toDateTimeValue(date, nextTime));
};

const clearValue = () => {
  emit("update:modelValue", "");
  open.value = false;
};

const applyValue = () => {
  if (!props.modelValue) selectDay(today);
  open.value = false;
};

const handleDocumentClick = (event: MouseEvent) => {
  if (!root.value?.contains(event.target as Node)) open.value = false;
};

onMounted(() => document.addEventListener("click", handleDocumentClick));
onBeforeUnmount(() => document.removeEventListener("click", handleDocumentClick));
</script>

<template>
  <div ref="root" class="date-picker-root">
    <button type="button" class="date-picker-field" @click="toggleOpen">
      <span class="date-picker-text" :class="{ empty: !modelValue }">
        {{ displayValue || placeholder || "Select date" }}
      </span>
      <span class="date-picker-icon" aria-hidden="true"></span>
    </button>

    <div v-if="open" class="date-picker-popover">
      <header class="date-picker-head">
        <button type="button" class="date-picker-nav" @click="moveMonth(-1)">‹</button>
        <strong>{{ monthLabel }}</strong>
        <button type="button" class="date-picker-nav" @click="moveMonth(1)">›</button>
      </header>

      <div class="date-picker-weekdays">
        <span v-for="day in weekdays" :key="day">{{ day }}</span>
      </div>

      <div class="date-picker-grid">
        <button v-for="day in calendarDays" :key="day.value" type="button" class="date-picker-day"
          :class="{ muted: day.muted, today: day.today, selected: day.selected }" @click="selectDay(day.date)">
          {{ day.label }}
        </button>
      </div>

      <div v-if="pickerType === 'datetime-local'" class="date-picker-time">
        <span>Time</span>
        <input :value="time" type="time" @input="updateTime(($event.target as HTMLInputElement).value)" />
      </div>

      <footer class="date-picker-actions">
        <button type="button" class="ghost dark" @click="clearValue">Clear</button>
        <button type="button" @click="applyValue">Done</button>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { ArcElement, Chart as ChartJS, Legend, Tooltip, type ChartOptions } from "chart.js";
import { Doughnut } from "vue-chartjs";
import { api } from "../api";
import CustomSelect from "../components/CustomSelect.vue";
import { useAuthStore } from "../stores/auth";
import { formatLocalDateTime } from "../utils/format";

ChartJS.register(ArcElement, Tooltip, Legend);

const auth = useAuthStore();
const metrics = ref<any>({});
const selectedCurrency = ref("");
const activeCurrencies = ref<string[]>([]);
const dateTo = ref("");
const dateFrom = ref("");
const draftDateFrom = ref("");
const draftDateTo = ref("");
const draftStartTime = ref("00:00");
const draftEndTime = ref("23:59");
const activeTimePicker = ref<"start" | "end" | null>(null);
const periodPickerOpen = ref(false);
const periodPickerRoot = ref<HTMLElement | null>(null);
const resolvingErrors = ref(false);
const runningCleanup = ref(false);
const today = new Date();
const rangeViewYear = ref(today.getFullYear());
const rangeViewMonth = ref(today.getMonth());
const dateLabelFormatter = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
const monthLabelFormatter = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
const weekdayFormatter = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const pad = (value: number) => String(value).padStart(2, "0");
const toDateValue = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const datePart = (value: string) => value.split("T")[0] ?? "";
const timePart = (value: string, fallback: string) => value.includes("T") ? value.split("T")[1]?.slice(0, 5) || fallback : fallback;
const dateTimeValue = (date: string, time: string) => date ? `${date}T${time}` : "";
const timeHours = Array.from({ length: 12 }, (_, index) => String(index + 1));
const timeMinutes = Array.from({ length: 60 }, (_, index) => pad(index));
const timeParts = (value: string) => {
  const [hour = "00", minute = "00"] = value.split(":");
  const hour24 = Number(hour);
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  return { hour: String(hour12), minute: minute.padStart(2, "0").slice(0, 2), period };
};
const timeDisplay = (value: string) => {
  const { hour, minute, period } = timeParts(value);
  return `${hour}:${minute} ${period}`;
};
const toTime24 = (hour: string, minute: string, period: string) => {
  const hourNumber = Number(hour);
  const hour24 = period === "PM" ? (hourNumber % 12) + 12 : hourNumber % 12;
  return `${pad(hour24)}:${minute}`;
};
const setDraftTime = (target: "start" | "end", part: "hour" | "minute" | "period", value: string) => {
  const current = timeParts(target === "start" ? draftStartTime.value : draftEndTime.value);
  const next = toTime24(
    part === "hour" ? value : current.hour,
    part === "minute" ? value : current.minute,
    part === "period" ? value : current.period
  );
  if (target === "start") draftStartTime.value = next;
  else draftEndTime.value = next;
};
const toggleTimePicker = (target: "start" | "end") => {
  activeTimePicker.value = activeTimePicker.value === target ? null : target;
};
const startOfDay = (value: string) => {
  const date = new Date(datePart(value));
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
};
const formatDateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateLabelFormatter.format(date);
};
const merchantCurrencies = computed<string[]>(() => {
  if (auth.merchantProfile?.currencies?.length) return auth.merchantProfile.currencies;
  if (metrics.value.currencies?.length) return metrics.value.currencies as string[];
  return activeCurrencies.value;
});
const dashboardCurrencies = computed<string[]>(() => auth.isMerchant ? merchantCurrencies.value : activeCurrencies.value);
const currencyOptions = computed(() => dashboardCurrencies.value.map((currency) => ({ value: currency, label: currency })));
const revenueCurrency = computed(() => metrics.value.currency ?? selectedCurrency.value ?? dashboardCurrencies.value[0] ?? "");
const formattedRevenue = computed(() => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(Number(metrics.value.revenue ?? 0)));
const periodLabel = computed(() => {
  if (dateFrom.value && dateTo.value) return `${formatDateLabel(dateFrom.value)} to ${formatDateLabel(dateTo.value)}`;
  if (dateFrom.value) return `Since ${formatDateLabel(dateFrom.value)}`;
  if (dateTo.value) return `Until ${formatDateLabel(dateTo.value)}`;
  return "All time";
});
const draftPeriodLabel = computed(() => {
  if (draftDateFrom.value && draftDateTo.value) return `${formatDateLabel(draftDateFrom.value)} to ${formatDateLabel(draftDateTo.value)}`;
  if (draftDateFrom.value) return `Select end date for ${formatDateLabel(draftDateFrom.value)}`;
  if (draftDateTo.value) return `Until ${formatDateLabel(draftDateTo.value)}`;
  return "Select a date range";
});
const totalViews = computed(() => (metrics.value.events ?? []).reduce((sum: number, event: any) => sum + Number(event.count ?? 0), 0));
const countMap = (items: any[] = []) => Object.fromEntries(items.map((item) => [item._id ?? "unknown", item.count ?? 0]));
const userCounts = computed(() => countMap(metrics.value.users?.byRole));
const orderCounts = computed(() => countMap(metrics.value.ordersByStatus));
const merchantCounts = computed(() => countMap(metrics.value.merchants?.byStatus));
const productCounts = computed(() => countMap(metrics.value.products?.byStatus));
const healthChecks = computed(() => metrics.value.health?.checks ?? []);
const recentErrors = computed(() => metrics.value.recentErrors ?? []);
const userRoleChart = computed(() => [
  { label: "System admins", value: Number(userCounts.value.system_admin ?? 0), color: "#0b2258" },
  { label: "Admins", value: Number(userCounts.value.admin ?? 0), color: "#aeadf0" },
  { label: "Merchants", value: Number(userCounts.value.merchant ?? 0), color: "#12b76a" },
  { label: "Customers", value: Number(userCounts.value.customer ?? 0), color: "#ff623b" }
]);
const userRoleTotal = computed(() => userRoleChart.value.reduce((sum, row) => sum + row.value, 0));
const userRoleChartData = computed(() => ({
  labels: userRoleChart.value.map((row) => row.label),
  datasets: [{
    data: userRoleChart.value.map((row) => row.value),
    backgroundColor: userRoleChart.value.map((row) => row.color),
    borderColor: "#FFF",
    borderWidth: 4,
    hoverOffset: 10,
    hoverBorderColor: "#fff",
    borderRadius: Number.MAX_VALUE,
  }]
}));
const userRoleChartOptions: ChartOptions<"doughnut"> = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: "85%",
  rotation: 0,
  circumference: 360,
  animation: {
    animateRotate: true,
    animateScale: false,
    duration: 1200,
    easing: "easeOutQuart"
  },
  plugins: {
    legend: { display: false },
    tooltip: {
      callbacks: {
        label: (context: any) => ` ${formatCount(context.parsed)}`
      }
    }
  }
};
const merchantPipelineChart = computed(() => [
  { label: "Approved", value: Number(merchantCounts.value.approved ?? 0), color: "#12b76a" },
  { label: "Pending", value: Number(merchantCounts.value.pending ?? 0), color: "#f79009" },
  { label: "Rejected", value: Number(merchantCounts.value.rejected ?? 0), color: "#f04438" },
  { label: "Suspended", value: Number(merchantCounts.value.suspended ?? 0), color: "#667085" },
  { label: "Verification queue", value: Number(metrics.value.merchants?.verificationPending ?? 0), color: "#0b2258" }
]);
const orderStatusChart = computed(() => [
  { label: "Pending", value: Number(orderCounts.value.pending ?? 0) },
  { label: "Accepted", value: Number(orderCounts.value.accepted ?? 0) },
  { label: "Completed", value: statusTotal(orderCounts.value, ["completed", "delivered", "picked_up"]) },
  { label: "Cancelled", value: statusTotal(orderCounts.value, ["cancelled", "rejected", "expired"]) }
]);
const productStatusChart = computed(() => [
  { label: "Published", value: Number(productCounts.value.Published ?? 0) },
  { label: "Draft", value: Number(productCounts.value.Draft ?? 0) },
  { label: "Scheduled", value: Number(productCounts.value.Scheduled ?? 0) },
  { label: "Archived", value: statusTotal(productCounts.value, ["Archived", "Expired"]) }
]);
const recentOrders = computed(() => metrics.value.recentOrders ?? []);
const topProducts = computed(() => metrics.value.topProducts ?? []);
const lowStockItems = computed(() => metrics.value.lowStock ?? []);
const formatCount = (value: unknown) => new Intl.NumberFormat().format(Number(value ?? 0));
const formatMoney = (value: unknown, currency = revenueCurrency.value) => `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(Number(value ?? 0))} ${currency}`;
const formatChange = (metric: any) => {
  if (!metrics.value.comparison?.hasPreviousPeriod || !metric) return "";
  const change = Number(metric.change ?? 0);
  const sign = change > 0 ? "+" : "";
  return `${sign}${change.toFixed(1)}% vs previous period`;
};
const statusTotal = (counts: Record<string, unknown>, keys: string[]) => keys.reduce((sum, key) => sum + Number(counts[key] ?? 0), 0);
const barWidth = (rows: { value: number }[], value: number) => {
  const max = Math.max(...rows.map((row) => row.value), 0);
  if (!max) return 0;
  return Math.max((value / max) * 100, value > 0 ? 8 : 0);
};
const barHeight = (rows: { value: number }[], value: number) => {
  const max = Math.max(...rows.map((row) => row.value), 0);
  if (!max) return 0;
  return Math.max((value / max) * 100, value > 0 ? 8 : 0);
};
const weekdays = computed(() => {
  const start = new Date(2024, 0, 7);
  return Array.from({ length: 7 }, (_, index) => weekdayFormatter.format(new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)));
});
const calendarMonth = (year: number, month: number) => {
  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay();
  const start = new Date(year, month, 1 - startOffset);
  return {
    key: `${year}-${month}`,
    label: monthLabelFormatter.format(firstDay),
    days: Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
      const value = toDateValue(date);
      return {
        date,
        value,
        label: date.getDate(),
        muted: date.getMonth() !== month,
        today: value === toDateValue(today)
      };
    })
  };
};
const rangeMonths = computed(() => [
  calendarMonth(rangeViewYear.value, rangeViewMonth.value),
  calendarMonth(new Date(rangeViewYear.value, rangeViewMonth.value + 1, 1).getFullYear(), new Date(rangeViewYear.value, rangeViewMonth.value + 1, 1).getMonth())
]);
const moveRangeMonths = (offset: number) => {
  const next = new Date(rangeViewYear.value, rangeViewMonth.value + offset, 1);
  rangeViewYear.value = next.getFullYear();
  rangeViewMonth.value = next.getMonth();
};
const selectedRangeStart = computed(() => startOfDay(draftDateFrom.value));
const selectedRangeEnd = computed(() => startOfDay(draftDateTo.value));
const rangeDayClass = (value: string) => {
  const date = startOfDay(value);
  const start = selectedRangeStart.value;
  const end = selectedRangeEnd.value;
  if (!date) return {};
  const time = date.getTime();
  const startTime = start?.getTime();
  const endTime = end?.getTime();
  return {
    selected: time === startTime || time === endTime,
    "range-start": time === startTime,
    "range-end": time === endTime,
    "in-range": startTime !== undefined && endTime !== undefined && time > startTime && time < endTime
  };
};
const selectRangeDay = (value: string) => {
  const selected = startOfDay(value);
  const start = selectedRangeStart.value;
  const end = selectedRangeEnd.value;
  if (!selected) return;
  if (!start || end) {
    draftDateFrom.value = dateTimeValue(value, draftStartTime.value);
    draftDateTo.value = "";
    return;
  }
  if (selected.getTime() < start.getTime()) {
    draftDateTo.value = draftDateFrom.value;
    draftDateFrom.value = dateTimeValue(value, draftStartTime.value);
    draftEndTime.value = timePart(draftDateTo.value, draftEndTime.value);
    return;
  }
  draftDateTo.value = dateTimeValue(value, draftEndTime.value);
};

const load = async () => {
  const path = auth.isMerchant ? "/analytics/merchant" : "/analytics/admin";
  const params = auth.isMerchant
    ? { currency: selectedCurrency.value || undefined, dateFrom: dateFrom.value || undefined, dateTo: dateTo.value || undefined }
    : { currency: selectedCurrency.value || undefined, dateFrom: dateFrom.value || undefined, dateTo: dateTo.value || undefined };
  metrics.value = (await api.get(path, { params })).data.data;
  if (metrics.value.currencies?.length && !metrics.value.currencies.includes(selectedCurrency.value)) {
    selectedCurrency.value = metrics.value.currencies[0];
  }
};

const resolveBackendErrors = async () => {
  if (resolvingErrors.value || auth.isMerchant) return;
  resolvingErrors.value = true;
  try {
    await api.post("/analytics/admin/errors/resolve");
    await load();
  } finally {
    resolvingErrors.value = false;
  }
};

const runSystemCleanup = async () => {
  if (runningCleanup.value || auth.isMerchant) return;
  runningCleanup.value = true;
  try {
    await api.post("/analytics/admin/maintenance/cleanup");
    await load();
  } finally {
    runningCleanup.value = false;
  }
};

const openPeriodPicker = () => {
  if (periodPickerOpen.value) {
    activeTimePicker.value = null;
    periodPickerOpen.value = false;
    return;
  }
  draftDateFrom.value = dateFrom.value;
  draftDateTo.value = dateTo.value;
  draftStartTime.value = timePart(dateFrom.value, "00:00");
  draftEndTime.value = timePart(dateTo.value, "23:59");
  activeTimePicker.value = null;
  const initial = startOfDay(dateFrom.value || dateTo.value);
  if (initial) {
    rangeViewYear.value = initial.getFullYear();
    rangeViewMonth.value = initial.getMonth();
  }
  periodPickerOpen.value = true;
};

const applyPeriod = () => {
  if (datePart(draftDateFrom.value)) draftDateFrom.value = dateTimeValue(datePart(draftDateFrom.value), draftStartTime.value);
  if (datePart(draftDateTo.value)) draftDateTo.value = dateTimeValue(datePart(draftDateTo.value), draftEndTime.value);
  dateFrom.value = draftDateFrom.value;
  dateTo.value = draftDateTo.value;
  activeTimePicker.value = null;
  periodPickerOpen.value = false;
};

const clearPeriod = () => {
  draftDateFrom.value = "";
  draftDateTo.value = "";
  draftStartTime.value = "00:00";
  draftEndTime.value = "23:59";
  dateFrom.value = "";
  dateTo.value = "";
  activeTimePicker.value = null;
  periodPickerOpen.value = false;
};

const handleDocumentClick = (event: MouseEvent) => {
  if (!periodPickerRoot.value?.contains(event.target as Node)) {
    activeTimePicker.value = null;
    periodPickerOpen.value = false;
  }
};

onMounted(async () => {
  document.addEventListener("click", handleDocumentClick);
  if (!auth.isMerchant || !auth.merchantProfile?.currencies?.length) {
    activeCurrencies.value = (await api.get("/currencies/active")).data.data.map((currency: any) => currency.code);
  }
  selectedCurrency.value = dashboardCurrencies.value[0] ?? "";
  await load();
});

watch(selectedCurrency, () => {
  load();
});
watch([dateFrom, dateTo], () => {
  load();
});

onBeforeUnmount(() => document.removeEventListener("click", handleDocumentClick));
</script>

<template>
  <section class="flexContainer">
    <header class="page-head">
      <h1>Dashboard Overview</h1>
    </header>

    <div class="filters overview-filters">
      <div class="audit-filters">
        <CustomSelect v-if="currencyOptions.length" v-model="selectedCurrency" class="overview-currency-select"
          :options="currencyOptions" />
      </div>

      <div ref="periodPickerRoot" class="overview-period">
        <button type="button" class="overview-period-trigger" @click="openPeriodPicker">
          <span>KPI period</span>
          {{ periodLabel }}
        </button>
        <div v-if="periodPickerOpen" class="overview-period-popover" @click="activeTimePicker = null">
          <header class="range-picker-head">
            <button type="button" class="date-picker-nav" aria-label="Previous month" @click="moveRangeMonths(-1)">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15 18 9 12l6-6" />
              </svg>
            </button>
            <strong>{{ draftPeriodLabel }}</strong>
            <button type="button" class="date-picker-nav" aria-label="Next month" @click="moveRangeMonths(1)">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </header>

          <div class="range-calendar-grid">
            <section v-for="month in rangeMonths" :key="month.key" class="range-calendar-month">
              <h3>{{ month.label }}</h3>
              <div class="range-weekdays">
                <span v-for="day in weekdays" :key="day">{{ day }}</span>
              </div>
              <div class="range-days">
                <button v-for="day in month.days" :key="`${month.key}-${day.value}`" type="button" class="range-day"
                  :class="[{ muted: day.muted, today: day.today }, rangeDayClass(day.value)]"
                  @click="selectRangeDay(day.value)">
                  {{ day.label }}
                </button>
              </div>
            </section>
          </div>

          <div class="range-time-grid">
            <label class="time-picker-field">
              <span>Start time</span>
              <button type="button" class="time-picker-trigger" :class="{ active: activeTimePicker === 'start' }"
                @click.stop="toggleTimePicker('start')">
                <span>{{ timeDisplay(draftStartTime) }}</span>
              </button>
              <div v-if="activeTimePicker === 'start'" class="time-picker-popover" @click.stop>
                <div class="time-picker-column">
                  <button v-for="hour in timeHours" :key="`start-hour-${hour}`" type="button"
                    :class="{ selected: timeParts(draftStartTime).hour === hour }"
                    @click="setDraftTime('start', 'hour', hour)">
                    {{ hour }}
                  </button>
                </div>
                <div class="time-picker-column">
                  <button v-for="minute in timeMinutes" :key="`start-minute-${minute}`" type="button"
                    :class="{ selected: timeParts(draftStartTime).minute === minute }"
                    @click="setDraftTime('start', 'minute', minute)">
                    {{ minute }}
                  </button>
                </div>
                <div class="time-picker-column time-period-column">
                  <button v-for="period in ['AM', 'PM']" :key="`start-period-${period}`" type="button"
                    :class="{ selected: timeParts(draftStartTime).period === period }"
                    @click="setDraftTime('start', 'period', period)">
                    {{ period }}
                  </button>
                </div>
              </div>
            </label>
            <label class="time-picker-field">
              <span>End time</span>
              <button type="button" class="time-picker-trigger" :class="{ active: activeTimePicker === 'end' }"
                @click.stop="toggleTimePicker('end')">
                <span>{{ timeDisplay(draftEndTime) }}</span>
              </button>
              <div v-if="activeTimePicker === 'end'" class="time-picker-popover" @click.stop>
                <div class="time-picker-column">
                  <button v-for="hour in timeHours" :key="`end-hour-${hour}`" type="button"
                    :class="{ selected: timeParts(draftEndTime).hour === hour }"
                    @click="setDraftTime('end', 'hour', hour)">
                    {{ hour }}
                  </button>
                </div>
                <div class="time-picker-column">
                  <button v-for="minute in timeMinutes" :key="`end-minute-${minute}`" type="button"
                    :class="{ selected: timeParts(draftEndTime).minute === minute }"
                    @click="setDraftTime('end', 'minute', minute)">
                    {{ minute }}
                  </button>
                </div>
                <div class="time-picker-column time-period-column">
                  <button v-for="period in ['AM', 'PM']" :key="`end-period-${period}`" type="button"
                    :class="{ selected: timeParts(draftEndTime).period === period }"
                    @click="setDraftTime('end', 'period', period)">
                    {{ period }}
                  </button>
                </div>
              </div>
            </label>
          </div>

          <div class="overview-period-actions">
            <button type="button" class="ghost dark" @click="clearPeriod">All time</button>
            <button type="button" @click="applyPeriod">Apply</button>
          </div>
        </div>
      </div>
    </div>


    <template v-if="auth.isMerchant">
      <div class="metric-grid admin-metric-grid">
        <RouterLink class="metric-card clickable" to="/orders"><span>Orders</span><strong>{{ formatCount(metrics.orders)
            }}</strong><small>{{ formatChange(metrics.comparison?.orders) || `${formatCount(orderCounts.pending)} pending in ${periodLabel}` }}</small></RouterLink>
        <article><span>Revenue</span><strong>{{ formattedRevenue }} {{ revenueCurrency }}</strong><small>{{
          formatChange(metrics.comparison?.revenue) || `Completed orders in ${periodLabel}` }}</small></article>
        <RouterLink class="metric-card clickable" to="/merchant/products"><span>Products</span><strong>{{
          formatCount(metrics.products?.total) }}</strong><small>{{ formatCount(productCounts.Published) }} published
            now</small></RouterLink>
        <RouterLink class="metric-card clickable" to="/inventory"><span>Inventory</span><strong>{{
          formatCount(metrics.inventory?.total) }}</strong><small>{{ formatCount(metrics.lowStockCount) }} low stock
            items</small></RouterLink>
        <article><span>Views</span><strong>{{ formatCount(metrics.views) }}</strong><small>Store and product views in {{
          formatChange(metrics.comparison?.views) || periodLabel }}</small></article>
        <article><span>Low stock</span><strong>{{ formatCount(metrics.lowStockCount) }}</strong><small>Current active
            inventory</small></article>
      </div>

      <div class="overview-grid merchant-overview-grid">
        <section class="overview-panel">
          <h2>Orders by status</h2>
          <div class="vertical-bar-chart order-chart">
            <article v-for="row in orderStatusChart" :key="row.label">
              <strong>{{ formatCount(row.value) }}</strong>
              <div class="vertical-bar-track">
                <span :style="{ height: `${barHeight(orderStatusChart, row.value)}%` }"></span>
              </div>
              <span>{{ row.label }}</span>
            </article>
          </div>
        </section>

        <section class="overview-panel">
          <h2>Products</h2>
          <div class="bar-chart merchant-chart">
            <article v-for="row in productStatusChart" :key="row.label" class="bar-chart-row">
              <div class="bar-chart-head">
                <span>{{ row.label }}</span>
                <strong>{{ formatCount(row.value) }}</strong>
              </div>
              <div class="bar-chart-track">
                <span :style="{ width: `${barWidth(productStatusChart, row.value)}%` }"></span>
              </div>
            </article>
          </div>
        </section>

        <section class="overview-panel span-2">
          <h2>Recent orders</h2>
          <div class="activity-table">
            <article v-for="order in recentOrders" :key="order._id">
              <span>{{ order.orderNumber }}</span>
              <strong>{{ order.status }}</strong>
              <small>{{ formatMoney(order.total, order.currency) }} · {{ formatLocalDateTime(order.createdAt)
              }}</small>
            </article>
            <p v-if="!recentOrders.length" class="muted">No orders in this period.</p>
          </div>
        </section>

        <section class="overview-panel span-2">
          <h2>Top viewed products</h2>
          <div class="activity-table">
            <article v-for="product in topProducts" :key="product._id">
              <span>{{ formatCount(product.count) }} views</span>
              <strong>{{ product.name }}</strong>
              <small>Product interest in {{ periodLabel }}</small>
            </article>
            <p v-if="!topProducts.length" class="muted">No product views in this period.</p>
          </div>
        </section>

        <section class="overview-panel span-2">
          <h2>Low stock</h2>
          <div class="activity-table">
            <article v-for="item in lowStockItems" :key="item._id">
              <span>{{ item.sku || "No SKU" }}</span>
              <strong>{{ item.productId?.name ?? "Inventory item" }}</strong>
              <small>{{ formatCount(item.quantityAvailable) }} available</small>
            </article>
            <p v-if="!lowStockItems.length" class="muted">No low-stock inventory.</p>
          </div>
        </section>
      </div>
    </template>

    <template v-else>
      <div v-if="false" ref="periodPickerRoot" class="overview-period">
        <button type="button" class="overview-period-trigger" @click="openPeriodPicker">
          <span>KPI period</span>
          {{ periodLabel }}
        </button>
        <div v-if="periodPickerOpen" class="overview-period-popover">
          <header class="range-picker-head">
            <button type="button" class="date-picker-nav" aria-label="Previous month" @click="moveRangeMonths(-1)">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15 18 9 12l6-6" />
              </svg>
            </button>
            <strong>{{ draftPeriodLabel }}</strong>
            <button type="button" class="date-picker-nav" aria-label="Next month" @click="moveRangeMonths(1)">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </header>

          <div class="range-calendar-grid">
            <section v-for="month in rangeMonths" :key="month.key" class="range-calendar-month">
              <h3>{{ month.label }}</h3>
              <div class="range-weekdays">
                <span v-for="day in weekdays" :key="day">{{ day }}</span>
              </div>
              <div class="range-days">
                <button v-for="day in month.days" :key="`${month.key}-${day.value}`" type="button" class="range-day"
                  :class="[{ muted: day.muted, today: day.today }, rangeDayClass(day.value)]"
                  @click="selectRangeDay(day.value)">
                  {{ day.label }}
                </button>
              </div>
            </section>
          </div>

          <div class="range-time-grid">
            <label>
              <span>Start time</span>
              <input v-model="draftStartTime" type="time" />
            </label>
            <label>
              <span>End time</span>
              <input v-model="draftEndTime" type="time" />
            </label>
          </div>

          <div class="overview-period-actions">
            <button type="button" class="ghost dark" @click="clearPeriod">All time</button>
            <button type="button" @click="applyPeriod">Apply</button>
          </div>
        </div>
      </div>

      <div class="overview-status-band" :class="{ warning: !metrics.health?.allSystemsGo }">
        <span class="system-status-icon" aria-hidden="true"></span>
        <div class="system-status-copy">
          <span>System status</span>
          <strong>{{ metrics.health?.allSystemsGo ? "All systems go" : "Needs attention" }}</strong>
          <small>{{ metrics.health?.allSystemsGo ? "Backend, database, and API checks are healthy." : "Review health checks and recent backend errors." }}</small>
        </div>
        <div class="system-status-actions">
          <span class="system-status-badge">{{ recentErrors.length ? `${recentErrors.length} API errors` : "No API errors"
          }}</span>
          <button type="button" class="ghost dark" :disabled="runningCleanup" @click="runSystemCleanup">{{
            runningCleanup ? "Cleaning..." : "Cleanup" }}</button>
        </div>
      </div>

      <div class="metric-grid admin-metric-grid">
        <RouterLink class="metric-card clickable" to="/users"><span>Users</span><strong>{{
          formatCount(metrics.users?.total) }}</strong><small>{{ formatCount(metrics.users?.active) }} active in
            {{ periodLabel }}</small></RouterLink>
        <RouterLink class="metric-card clickable" to="/orders"><span>Orders</span><strong>{{ formatCount(metrics.orders)
            }}</strong><small>{{ formatChange(metrics.comparison?.orders) || `${formatCount(orderCounts.pending)} pending in ${periodLabel}` }}</small></RouterLink>
        <article><span>Revenue</span><strong>{{ formattedRevenue }} {{ revenueCurrency }}</strong><small>{{
          formatChange(metrics.comparison?.revenue) || `Completed orders in ${periodLabel}` }}</small></article>
        <RouterLink class="metric-card clickable" to="/merchants"><span>Merchants</span><strong>{{
          formatCount(metrics.merchants?.total) }}</strong><small>{{ formatCount(merchantCounts.pending) }} pending in
            {{ periodLabel }} · {{ formatCount(merchantCounts.rejected) }} rejected</small></RouterLink>
        <RouterLink class="metric-card clickable" to="/products"><span>Products</span><strong>{{
          formatCount(metrics.products?.total) }}</strong><small>{{ formatCount(productCounts.Published) }} published
            in
            {{ periodLabel }}</small></RouterLink>
        <article><span>Reports</span><strong>{{ formatCount(metrics.reports?.open) }}</strong><small>Open or in
            review in {{ periodLabel }}</small></article>
        <article><span>Low stock</span><strong>{{ formatCount(metrics.lowStockCount) }}</strong><small>Current active
            inventory</small></article>
        <article><span>Events</span><strong>{{ formatCount(totalViews) }}</strong><small>Tracked API events</small>
        </article>
      </div>

      <div class="overview-grid">
        <section class="overview-panel">
          <h2>Health checks</h2>
          <div class="health-list">
            <article v-for="check in healthChecks" :key="check.key" class="health-row">
              <span class="status-dot" :class="check.status"></span>
              <div style="display:flex;gap:10px;">
                <strong>{{ check.label }}</strong>
                <small>{{ check.detail }}</small>
              </div>
            </article>
          </div>
        </section>

        <section class="overview-panel">
          <h2>Users by role</h2>
          <div class="pie-chart-layout">
            <div class="pie-chart">
              <Doughnut v-if="userRoleTotal" :data="userRoleChartData" :options="userRoleChartOptions" />
              <span v-else class="pie-chart-empty"></span>
              <strong style="z-index: -1;">{{ formatCount(userRoleTotal) }}</strong>
              <small style="z-index: -1;">Total users</small>
            </div>
            <div class="pie-legend">
              <article v-for="row in userRoleChart" :key="row.label">
                <span class="legend-dot" :style="{ background: row.color }"></span>
                <span>{{ row.label }}</span>
                <strong>{{ formatCount(row.value) }}</strong>
              </article>
            </div>
          </div>
        </section>

        <section class="overview-panel">
          <h2>Merchant pipeline</h2>
          <div class="bar-chart merchant-chart">
            <article v-for="row in merchantPipelineChart" :key="row.label" class="bar-chart-row">
              <div class="bar-chart-head">
                <span>{{ row.label }}</span>
                <strong>{{ formatCount(row.value) }}</strong>
              </div>
              <div class="bar-chart-track">
                <span
                  :style="{ width: `${barWidth(merchantPipelineChart, row.value)}%`, background: row.color }"></span>
              </div>
            </article>
          </div>
        </section>

        <section class="overview-panel">
          <h2>Orders by status</h2>
          <div class="vertical-bar-chart order-chart">
            <article v-for="row in orderStatusChart" :key="row.label">
              <strong>{{ formatCount(row.value) }}</strong>
              <div class="vertical-bar-track">
                <span :style="{ height: `${barHeight(orderStatusChart, row.value)}%` }"></span>
              </div>
              <span>{{ row.label }}</span>
            </article>
          </div>
        </section>

        <section class="overview-panel span-2">
          <div class="overview-panel-head">
            <h2>Recent backend errors</h2>
            <button v-if="recentErrors.length" type="button" class="ghost dark" :disabled="resolvingErrors"
              @click="resolveBackendErrors">
              {{ resolvingErrors ? "Checking..." : "OK" }}
            </button>
          </div>
          <div class="activity-table error-table">
            <article v-for="error in recentErrors" :key="`${error.at}-${error.method}-${error.path}`">
              <div style="display: flex;gap:10px;">
                <strong>{{ error.statusCode }} {{ error.method }}</strong>
                <span>{{ error.path }}</span>
              </div>
              <small>{{ error.message }} · {{ formatLocalDateTime(error.at) }}</small>
            </article>
            <p v-if="!recentErrors.length" class="muted">No backend errors recorded since this server started.</p>
          </div>
        </section>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, onBeforeUnmount, watch, nextTick } from "vue";
import { apiOrigin } from "../api";
import PaginationBar from "./PaginationBar.vue";
import SkeletonLoader from "./SkeletonLoader.vue";
import { formatKeyValueList, formatOpeningHours, formatProductTypeFields, formatTableValue, mapsUrlFromLocation } from "../utils/format";
import lottie from "lottie-web";
import type { AnimationItem } from "lottie-web";
import loadingAnimation from "../assets/animations/empty.json";

type Column = {
  key: string;
  label?: string;
  format?: "attributes" | "fields" | "image" | "price" | "maps" | "openingHours";
};

const props = defineProps<{
  title: string;
  rows: any[];
  loading?: boolean;
  loadingSearch?: boolean;
  columns?: Column[];
  total?: number;
  page?: number;
  limit?: number;
}>();

const lottieContainer = ref<HTMLDivElement | null>(null);
let animation: AnimationItem | null = null;

const startLottie = async () => {
  await nextTick();

  if (!lottieContainer.value || animation) return;

  animation = lottie.loadAnimation({
    container: lottieContainer.value,
    renderer: "svg",
    loop: true,
    autoplay: true,
    animationData: loadingAnimation,
  });
};

const stopLottie = () => {
  animation?.destroy();
  animation = null;
};

watch(
  () => [props.loading, props.rows.length],
  ([loading, rowCount]) => {
    if (!loading && rowCount === 0) {
      startLottie();
    } else {
      stopLottie();
    }
  },
  { immediate: true }
);

onBeforeUnmount(stopLottie);



const emit = defineEmits<{ search: [query: string]; pageChange: [page: number]; limitChange: [limit: number] }>();
const search = ref("");
const internalLoadingSearch = ref(false);
const isLoadingSearch = computed(() => props.loadingSearch || internalLoadingSearch.value);
const showInitialLoading = computed(() => props.loading && !props.rows.length && !isLoadingSearch.value);
const totalRows = computed(() => props.total ?? props.rows.length);
const currentPage = computed(() => Math.max(props.page ?? 1, 1));
const currentLimit = computed(() => props.limit ?? Math.max(props.rows.length, 1));
const internalColumns = new Set(["__v", "createdAt", "updatedAt", "deletedAt"]);
const visibleColumns = computed<Column[]>(() => {
  if (props.columns) return props.columns;

  const keys = Object.keys(props.rows[0] ?? {}).filter((key) => !internalColumns.has(key));
  const selected = keys.slice(0, 6);
  if (keys.includes("isActive") && !selected.includes("isActive")) selected.splice(Math.max(selected.length - 1, 0), 1, "isActive");

  return selected.map((key) => ({ key, label: key === "isActive" ? "Active" : undefined }));
});

const cellValue = (row: Record<string, unknown>, key: string) => {
  if (key === "actorId") {
    const actor = row.actorId as { name?: string; email?: string; phone?: string; role?: string } | undefined;
    return [actor?.name, actor?.email ?? actor?.phone].filter(Boolean).join(" - ") || "Unknown actor";
  }
  if (key === "actorRole" && !row.actorRole) {
    const actor = row.actorId as { role?: string } | undefined;
    return actor?.role;
  }
  return row[key];
};

const formatCell = (row: Record<string, unknown>, column: Column) => {
  const value = cellValue(row, column.key);
  if (column.format === "openingHours") return formatOpeningHours(value);
  if (column.format === "fields") return formatProductTypeFields(value);
  return column.format === "attributes" ? formatKeyValueList(value) : formatTableValue(value);
};

const auditTimestampParts = (value: unknown) => {
  const date = new Date(String(value ?? ""));
  if (Number.isNaN(date.getTime())) return { date: String(value ?? ""), time: "" };
  const datePart = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "2-digit" }).format(date);
  const timePart = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(date);
  return { date: datePart, time: timePart };
};

const actorParts = (row: Record<string, unknown>) => {
  const actor = row.actorId as { name?: string; email?: string; phone?: string; role?: string } | undefined;
  return {
    name: actor?.name ?? "Unknown actor",
    role: actor?.role ?? row.actorRole ?? "",
    email: actor?.email ?? actor?.phone ?? ""
  };
};

const compactUserAgent = (value: unknown) => {
  const agent = String(value ?? "");
  if (!agent) return "Unknown client";
  const browser = agent.includes("Edg/")
    ? `Edge ${agent.match(/Edg\/([\d.]+)/)?.[1] ?? ""}`
    : agent.includes("Chrome/")
      ? `Chrome ${agent.match(/Chrome\/([\d.]+)/)?.[1] ?? ""}`
      : agent.includes("Firefox/")
        ? `Firefox ${agent.match(/Firefox\/([\d.]+)/)?.[1] ?? ""}`
        : agent.includes("Safari/")
          ? `Safari ${agent.match(/Version\/([\d.]+)/)?.[1] ?? ""}`
          : "Browser";
  const os = agent.includes("Windows NT 10.0")
    ? "Windows"
    : agent.includes("Mac OS X")
      ? "macOS"
      : agent.includes("Android")
        ? "Android"
        : agent.includes("iPhone") || agent.includes("iPad")
          ? "iOS"
          : "";
  return [browser.trim(), os].filter(Boolean).join(" on ");
};

const auditDetails = (row: Record<string, unknown>) => {
  const after = (row.afterData ?? {}) as Record<string, unknown>;
  const before = (row.beforeData ?? {}) as Record<string, unknown>;
  const data = Object.keys(after).length ? after : before;
  const action = String(row.action ?? "");
  const idActions = new Set(["MERCHANT_CREATED", "PRODUCT_CREATED", "CATEGORY_CREATED", "MERCHANT_CATEGORY_UPDATED", "PRODUCT_TYPE_CREATED", "UNIT_CREATED", "UNIT_UPDATED", "UNIT_DELETED"]);
  const entityId = row.entityId ?? data._id;
  if (row.action === "NOTIFICATION_SENT") {
    return [
      data.title ? `Title: ${data.title}` : "",
      data.body ? `Body: ${data.body}` : "",
      data.type ? `Type: ${data.type}` : "",
      data.target ? `Target: ${data.target}` : "",
      data.count !== undefined ? `Recipients: ${data.count}` : ""
    ].filter(Boolean);
  }
  const name = data.name ?? data.title ?? data.email ?? data.phone ?? data.slug ?? row.entityId;
  const status = data.status ? `Status: ${data.status}` : "";
  return [
    idActions.has(action) && entityId ? `ID: ${entityId}` : "",
    name ? `Item: ${name}` : "",
    status
  ].filter(Boolean);
};

const priceParts = (row: Record<string, unknown>) => ({
  original: formatTableValue(row.originalPrice),
  discounted: formatTableValue(row.discountedPrice),
  currency: String(row.currency ?? "")
});

const locationParts = (row: Record<string, unknown>, key: string) => ({
  url: mapsUrlFromLocation(cellValue(row, key)),
  label: [row.city, row.area].filter(Boolean).join(", ") || "Location"
});

const mediaUrl = (value: unknown) => {
  const url = String(value ?? "");
  if (!url) return "";
  return url.startsWith("http://") || url.startsWith("https://") ? url : `${apiOrigin}${url.startsWith("/") ? "" : "/"}${url}`;
};

let searchTimer: ReturnType<typeof setTimeout>;
watch(search, (query) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    internalLoadingSearch.value = true;
    emit("search", query.trim());
  }, 600);
});

watch(
  () => props.rows,
  () => {
    internalLoadingSearch.value = false;
  }
);

watch(
  () => props.loading,
  (loading) => {
    if (!loading) internalLoadingSearch.value = false;
  }
);

onBeforeUnmount(() => clearTimeout(searchTimer));

</script>

<template>
  <section class="flexContainer">
    <header class="page-head">
      <h1 style="display:flex;gap:15px;">
        {{ title }} <span class="title-count">{{ totalRows }}</span>
      </h1>
      <slot name="actions" />
    </header>

    <div v-if="!showInitialLoading" class="filters">
      <div class="search-wrap">
        <input v-model="search" class="search" :placeholder="`Search ${title}`" />
        <div v-if="isLoadingSearch" class="searchSpinner"></div>
      </div>
      <slot name="filters" />
    </div>

    <div v-if="showInitialLoading">
      <SkeletonLoader width="260px" height="20px" style="margin-bottom: 20px;" />
      <SkeletonLoader variant="table" :rows="8" :columns="5" />
    </div>

    <div v-else-if="!rows.length" class="lottie-container">
      <div ref="lottieContainer" class="lottie-box"></div>
      No data
    </div>

    <div v-else class="table-wrap">
      <table>
        <thead>
          <tr>
            <th v-for="column in visibleColumns" :key="column.key">{{ column.label ?? column.key }}</th>
            <th v-if="$slots.rowActions">Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="row._id ?? index">
            <td v-for="column in visibleColumns" :key="column.key">
              <a v-if="column.format === 'image' && cellValue(row, column.key)"
                :href="mediaUrl(cellValue(row, column.key))" target="_blank" rel="noreferrer">
                <img class="table-thumb" :src="mediaUrl(cellValue(row, column.key))" alt="" />
              </a>
              <span v-else-if="column.key === 'createdAt'" class="timestamp-cell">
                <strong>{{ auditTimestampParts(row.createdAt).date }}</strong>
                <span>{{ auditTimestampParts(row.createdAt).time }}</span>
              </span>
              <span v-else-if="column.key === 'actorId'" class="actor-cell">
                <span>
                  <strong>{{ actorParts(row).name }}</strong>
                  <p class="actorRole" v-if="actorParts(row).role">{{ actorParts(row).role }}</p>
                </span>
                <small>{{ actorParts(row).email }}</small>
              </span>
              <span v-else-if="column.key === 'auditDetails'" class="audit-details-cell">
                <span v-for="detail in auditDetails(row)" :key="detail">{{ detail }}</span>
                <span v-if="!auditDetails(row).length">No extra details</span>
              </span>
              <span v-else-if="column.key === 'userAgent'" :title="String(row.userAgent ?? '')">{{
                compactUserAgent(row.userAgent) }}</span>
              <span v-else-if="column.format === 'price'" class="price-cell">
                <s>{{ priceParts(row).original }}</s>
                <strong>{{ priceParts(row).discounted }}</strong>
                <span>{{ priceParts(row).currency }}</span>
              </span>
              <span v-else-if="column.format === 'maps'" class="location-cell">
                <span>{{ locationParts(row, column.key).label }}</span>
                <a class="link-button" v-if="locationParts(row, column.key).url"
                  :href="locationParts(row, column.key).url" target="_blank" rel="noreferrer">Google Maps</a>
              </span>
              <table v-else-if="column.format === 'attributes' || column.format === 'fields'"
                v-html="formatCell(row, column)" class="smallTable"></table>
              <span v-else>{{ formatCell(row, column) }}</span>
            </td>
            <td v-if="$slots.rowActions">
              <slot name="rowActions" :row="row" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <PaginationBar v-if="!showInitialLoading" :total="totalRows" :page="currentPage" :limit="currentLimit"
      :loading="loading" @page-change="emit('pageChange', $event)" @limit-change="emit('limitChange', $event)" />
  </section>
</template>

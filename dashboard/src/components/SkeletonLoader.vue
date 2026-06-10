<script setup lang="ts">
const props = withDefaults(defineProps<{
  variant?: "table" | "lines" | "div";
  rows?: number;
  columns?: number;
  width?: string;
  height?: string;
}>(), {
  variant: "div",
  rows: 5,
  columns: 4,
  width: '100%',
  height: '40px'
});
</script>

<template>
  <div v-if="props.variant === 'table'" class="skeleton-table table-wrap" aria-hidden="true">
    <table>
      <thead>
        <tr>
          <th v-for="column in props.columns" :key="`head-${column}`">
            <span class="skeleton-bar skeleton-head"></span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in props.rows" :key="`row-${row}`">
          <td v-for="column in props.columns" :key="`cell-${row}-${column}`">
            <span class="skeleton-bar" :style="{ width: `${96 - ((row + column) % 4) * 14}%` }"></span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <div v-else-if="props.variant === 'lines'" class="skeleton-lines" aria-hidden="true">
    <span v-for="row in props.rows" :key="`line-${row}`" class="skeleton-bar"
      :style="{ width: `${96 - (row % 4) * 12}%` }"></span>
  </div>

  <div v-else aria-hidden="true" class="skeleton-bar-div" :style="{ width: props.width, height: props.height }"></div>
</template>

<style scoped>
.skeleton-lines {
  display: grid;
  gap: 12px;
  padding: 16px;
  background: white;
  border: 1px solid #e2e6ec;
  border-radius: 8px;
}

.skeleton-table table {
  min-width: 760px;
  width:100%;
}

.skeleton-bar {
  display: block;
  height: 14px;
  border-radius: 999px;
  background: linear-gradient(90deg, #cdcdcd 25%, #f8fafc 37%, #cdcdcd 63%);
  background-size: 400% 100%;
  animation: skeleton-shimmer 1.25s ease-in-out infinite;
}

.skeleton-bar-div {
  display: block;
  height: 14px;
  border-radius: 6px;
  background: linear-gradient(90deg, #cdcdcd 25%, #f8fafc 37%, #cdcdcd 63%);
  background-size: 400% 100%;
  animation: skeleton-shimmer 1.25s ease-in-out infinite;
}

.skeleton-head {
  width: 70%;
  height: 12px;
}

@keyframes skeleton-shimmer {
  0% {
    background-position: 100% 0;
  }

  100% {
    background-position: 0 0;
  }
}
</style>

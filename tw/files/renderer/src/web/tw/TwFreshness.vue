<template>
  <button
    v-if="fetchedAt"
    class="btn flex items-center mx-1 whitespace-nowrap"
    :class="stale ? 'text-yellow-400' : 'text-gray-400'"
    :title="t('tw.refresh_hint')"
    @click="refresh"
  >
    <i class="fas fa-redo mr-1" />{{ label }}
  </button>
</template>

<script setup lang="ts">
import { computed, onUnmounted, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { twFetchedAt, twRequestRefresh } from "./freshness";

const props = defineProps<{ resultId?: string }>();
const emit = defineEmits<{ (e: "refresh"): void }>();
const { t } = useI18n();

const STALE_MIN = 5;
const now = shallowRef(Date.now());
const timer = setInterval(() => (now.value = Date.now()), 15 * 1000);
onUnmounted(() => clearInterval(timer));

const fetchedAt = computed(() => twFetchedAt(props.resultId));
const minutes = computed(() =>
  fetchedAt.value
    ? Math.max(0, Math.floor((now.value - fetchedAt.value) / 60000))
    : 0,
);
const stale = computed(() => minutes.value >= STALE_MIN);
const label = computed(() =>
  minutes.value < 1
    ? t("tw.fresh_now")
    : `${minutes.value}${t("tw.fresh_min")}`,
);

function refresh() {
  twRequestRefresh();
  now.value = Date.now();
  emit("refresh");
}
</script>

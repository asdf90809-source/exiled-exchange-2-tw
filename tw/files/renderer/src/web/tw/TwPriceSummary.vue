<template>
  <div
    v-if="summary"
    class="mx-2 mb-2 grid grid-cols-3 gap-x-1 rounded bg-gray-800 text-center"
  >
    <div
      v-for="cell in summary"
      :key="cell.label"
      class="py-1"
      :title="cell.hint"
    >
      <div class="text-xs text-gray-400">{{ cell.label }}</div>
      <div
        class="font-sans text-lg font-semibold leading-tight"
        :class="cell.currency === 'div' ? 'tw-gold' : 'text-gray-100'"
      >
        {{ cell.value }}
        <span class="text-sm font-normal">{{ $twCur(cell.currency) }}</span>
      </div>
      <div v-if="cell.chaos" class="text-xs text-gray-400">{{ cell.chaos }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { displayRounding, usePoeninja } from "@/web/background/Prices";
import { twDivToChaos, twToDivine } from "./currency";

type Listing =
  | { priceAmount: number; priceCurrency: string; isMine?: boolean }
  | undefined;

const props = defineProps<{ results: ReadonlyArray<Listing> }>();
const { t } = useI18n();
const { autoCurrency } = usePoeninja();

const SAMPLE = 10; // 取最便宜的 10 筆計算
const SKIP_BAIT = 2; // 建議售價略過最低 2 筆（常見的釣魚價／錯標）

const summary = computed(() => {
  const values: number[] = [];
  for (const r of props.results) {
    if (!r || r.isMine || !(r.priceAmount > 0)) continue;
    const div = twToDivine(r.priceAmount, r.priceCurrency);
    if (div != null) values.push(div);
    if (values.length >= SAMPLE) break;
  }
  if (!values.length) return null;
  values.sort((a, b) => a - b);

  const mid = values.length >> 1;
  const median =
    values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
  const suggest = values[Math.min(SKIP_BAIT, values.length - 1)];

  const cell = (label: string, hint: string, div: number) => {
    const cv = autoCurrency(div);
    return {
      label,
      hint,
      value: displayRounding(cv.min, true),
      currency: cv.currency,
      // 換算成當下混沌石；本身已是混沌石時不重複顯示
      chaos: cv.currency === "chaos" ? "" : twDivToChaos(div),
    };
  };
  return [
    cell(t("tw.sum_min"), t("tw.sum_min_hint"), values[0]),
    cell(t("tw.sum_median"), t("tw.sum_median_hint", [values.length]), median),
    cell(t("tw.sum_suggest"), t("tw.sum_suggest_hint"), suggest),
  ];
});
</script>

<template>
  <Widget :config="config" move-handles="corners" :inline-edit="false">
    <div
      class="widget-default-style p-1 flex flex-col"
      style="min-width: 13rem"
    >
      <div class="text-center text-gray-400 pb-1">
        {{ t("tw.rates_title") }}
      </div>
      <div v-if="!rows.length" class="text-center p-2 text-gray-400">
        {{ initialLoading() ? t("tw.rates_loading") : t("tw.rates_no_data") }}
      </div>
      <div
        v-for="row in rows"
        :key="row.ref"
        class="flex items-center gap-x-2 px-1"
      >
        <span class="flex-1 truncate">{{ row.name }}</span>
        <span>{{ row.value }}</span>
        <span
          class="w-14 text-right"
          :class="row.change >= 0 ? 'text-green-400' : 'text-red-400'"
          :title="t('tw.rates_change')"
          >{{ row.changeText }}</span
        >
      </div>
    </div>
  </Widget>
</template>

<script lang="ts">
import type { WidgetSpec } from "@/web/overlay/interfaces";

export default {
  widget: {
    type: "tw-rates",
    instances: "multi",
    trNameKey: "tw.rates_name",
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, nextTick, onUnmounted, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import Widget from "@/web/overlay/Widget.vue";
import type { WidgetManager } from "@/web/overlay/interfaces";
import type { Widget as IWidget, Anchor } from "@/web/overlay/widgets";
import { ITEM_BY_REF } from "@/assets/data";
import { usePoeninja, displayRounding } from "@/web/background/Prices";

const props = defineProps<{ config: IWidget & { anchor: Anchor } }>();
const { t } = useI18n();
const wm = inject<WidgetManager>("wm")!;
const {
  xchgRate,
  xchgRateCurrency,
  findPriceByQuery,
  autoCurrency,
  queuePricesFetch,
  initialLoading,
} = usePoeninja();

if (props.config.wmFlags[0] === "uninitialized") {
  props.config.wmFlags = ["invisible-on-blur"];
  props.config.anchor = { pos: "tr", x: 70, y: 10 };
  nextTick(() => wm.show(props.config.wmId));
}

// 追蹤的通貨（英文原名）；神聖石另外用匯率顯示
const TRACKED = [
  "Divine Orb",
  "Exalted Orb",
  "Chaos Orb",
  "Greater Exalted Orb",
  "Perfect Exalted Orb",
  "Perfect Jeweller's Orb",
  "Mirror of Kalandra",
];
const CURRENCY_NAME: Record<string, string> = {
  exalted: "崇高",
  chaos: "混沌",
  div: "神聖",
};

// poe.ninja 資料不是響應式的，定時刷新畫面
const tick = shallowRef(0);
queuePricesFetch();
const timer = setInterval(() => {
  queuePricesFetch();
  tick.value++;
}, 60 * 1000);
onUnmounted(() => clearInterval(timer));

const rows = computed(() => {
  void tick.value;
  const rate = xchgRate.value;
  const core = xchgRateCurrency.value?.id;
  if (!rate || !core) return [];
  const out: Array<{
    ref: string;
    name: string;
    value: string;
    change: number;
    changeText: string;
  }> = [];
  for (const ref of TRACKED) {
    try {
      const name = ITEM_BY_REF("ITEM", ref)?.[0]?.name ?? ref;
      const price = findPriceByQuery({ ns: "ITEM", name: ref });
      if (!price) continue;
      let value: string;
      if (ref === "Divine Orb") {
        value = `${displayRounding(rate)} ${CURRENCY_NAME[core] ?? core}`;
      } else {
        const cv = autoCurrency(price.primaryValue);
        if (cv.currency === core && cv.min === 1) continue; // 本身就是基準通貨
        value = `${displayRounding(cv.min, true)} ${CURRENCY_NAME[cv.currency] ?? cv.currency}`;
      }
      const change = price.sparkline?.totalChange ?? 0;
      out.push({
        ref,
        name,
        value,
        change,
        changeText: `${change >= 0 ? "+" : ""}${Math.round(change)}%`,
      });
    } catch (e) {
      console.warn("[tw] rates row failed", ref, e);
    }
  }
  return out;
});
</script>

<template>
  <Widget :config="config" move-handles="corners" :inline-edit="false">
    <div
      class="widget-default-style p-1 flex flex-col"
      style="min-width: 18rem; max-width: 26rem"
    >
      <div class="flex items-center pb-1">
        <span class="flex-1 text-gray-400">{{ t("tw.history_title") }}</span>
        <button v-if="history.length" class="btn" @click="twClearHistory">
          {{ t("tw.history_clear") }}
        </button>
      </div>
      <div v-if="!history.length" class="text-center p-2 text-gray-400">
        {{ t("tw.history_empty") }}
      </div>
      <div class="overflow-y-auto" style="max-height: 24rem">
        <button
          v-for="entry in history"
          :key="entry.id"
          class="flex w-full items-center gap-x-2 px-1 py-px hover:bg-gray-700 rounded text-left"
          :title="t('tw.history_recheck')"
          @click="recheck(entry, $event)"
        >
          <span class="text-gray-500 w-10 shrink-0">{{ ago(entry.time) }}</span>
          <span class="flex-1 truncate">{{ entry.name }}</span>
          <span class="text-gray-300 truncate" style="max-width: 10rem">{{
            entry.prices ?? "—"
          }}</span>
        </button>
      </div>
    </div>
  </Widget>
</template>

<script lang="ts">
import type { WidgetSpec } from "@/web/overlay/interfaces";

export default {
  widget: {
    type: "tw-history",
    instances: "multi",
    trNameKey: "tw.history_name",
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { inject, nextTick, onUnmounted, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import Widget from "@/web/overlay/Widget.vue";
import type { WidgetManager } from "@/web/overlay/interfaces";
import type { Widget as IWidget, Anchor } from "@/web/overlay/widgets";
import { Host } from "@/web/background/IPC";
import { twHistory, twClearHistory, type TwHistoryEntry } from "./history";

const props = defineProps<{ config: IWidget & { anchor: Anchor } }>();
const { t } = useI18n();
const wm = inject<WidgetManager>("wm")!;
const history = twHistory;

if (props.config.wmFlags[0] === "uninitialized") {
  props.config.wmFlags = ["invisible-on-blur"];
  props.config.anchor = { pos: "tl", x: 30, y: 30 };
  nextTick(() => wm.show(props.config.wmId));
}

// 每 30 秒更新「幾分鐘前」
const now = shallowRef(Date.now());
const timer = setInterval(() => (now.value = Date.now()), 30 * 1000);
onUnmounted(() => clearInterval(timer));

function ago(time: number) {
  const min = Math.max(0, Math.floor((now.value - time) / 60000));
  if (min < 1) return t("tw.history_now");
  if (min < 60) return `${min}${t("tw.history_min")}`;
  return `${Math.floor(min / 60)}${t("tw.history_hour")}`;
}

function recheck(entry: TwHistoryEntry, e: MouseEvent) {
  Host.selfDispatch({
    name: "MAIN->CLIENT::item-text",
    payload: {
      target: "price-check",
      clipboard: entry.rawText,
      position: {
        x: window.screenX + e.clientX,
        y: window.screenY + e.clientY,
      },
      focusOverlay: true,
    },
  });
}
</script>

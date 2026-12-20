<template>
  <div v-if="sections.length" class="mb-2 rounded bg-gray-900 text-sm">
    <button
      class="flex w-full items-center justify-between px-2 py-1 text-gray-400 hover:text-gray-200"
      @click="toggle"
    >
      <span>完整詞綴（繁中）· {{ total }} 條</span>
      <i class="fas" :class="open ? 'fa-chevron-up' : 'fa-chevron-down'" />
    </button>
    <div v-if="open" class="px-2 pb-1">
      <div
        v-for="(sec, si) in sections"
        :key="si"
        :class="{ 'mt-1 border-t border-gray-700 pt-1': si }"
      >
        <div
          v-for="(l, li) in sec"
          :key="li"
          class="leading-snug"
          :class="l.ok ? 'text-blue-300' : 'text-gray-500'"
          :title="l.src ?? (l.ok ? undefined : '查無官方繁中翻譯，保留英文')"
        >
          <span
            v-if="l.tag"
            class="mr-1 rounded bg-gray-700 px-1 text-xs text-gray-300"
            >{{ l.tag }}</span
          >{{ l.text }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import type { ParsedItem } from "@/parser";
import { AppConfig } from "@/web/Config";
import { twLoadTables, twTranslateItemText, type TwStatTables } from "./mod-translate";

const props = defineProps<{ item: ParsedItem }>();

const KEY = "tw.modlist.open";
const open = ref(localStorage.getItem(KEY) !== "0");
function toggle() {
  open.value = !open.value;
  localStorage.setItem(KEY, open.value ? "1" : "0");
}

const tables = shallowRef<TwStatTables | null>(null);
const hasEnglishMods = computed(
  () =>
    AppConfig().language === "cmn-Hant" &&
    /[A-Za-z]{3}/.test(props.item.rawText?.split(/\r?\n--------\r?\n/).slice(1).join("\n") ?? ""),
);
watch(
  hasEnglishMods,
  async (need) => {
    if (need && !tables.value) tables.value = await twLoadTables();
  },
  { immediate: true },
);

const sections = computed(() =>
  hasEnglishMods.value && tables.value
    ? twTranslateItemText(props.item.rawText, tables.value)
    : [],
);
const total = computed(() =>
  sections.value.reduce((n, s) => n + s.filter((l) => l.src).length, 0),
);
</script>

// 查價歷史（繁中版限定）：記住最近 20 件查過的物品與最低售價
import { shallowRef, watch } from "vue";
import type { ParsedItem } from "@/parser";
import type { PricingResult } from "@/web/price-check/trade/pathofexile-trade";

export interface TwHistoryEntry {
  id: number;
  time: number;
  name: string;
  rawText: string;
  prices: string | null;
}

const STORAGE_KEY = "tw-price-history";
const MAX_ENTRIES = 20;
const CURRENCY_NAME: Record<string, string> = {
  exalted: "崇高",
  divine: "神聖",
  chaos: "混沌",
};

function load(): TwHistoryEntry[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(list)
      ? (list as TwHistoryEntry[])
          .filter((e) => typeof e?.rawText === "string")
          .slice(0, MAX_ENTRIES)
      : [];
  } catch {
    return [];
  }
}

export const twHistory = shallowRef<TwHistoryEntry[]>(load());

function save(list: TwHistoryEntry[]) {
  twHistory.value = list;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // 無法寫入時只保留在記憶體，不影響查價
  }
}

export function twRecordCheck(item: ParsedItem) {
  try {
    const rawText = item.rawText;
    if (!rawText) return;
    const now = Date.now();
    const old = twHistory.value.find((e) => e.rawText === rawText);
    const rest = twHistory.value.filter((e) => e.rawText !== rawText);
    save(
      [
        {
          id: now,
          time: now,
          name: item.info?.name ?? "?",
          rawText,
          prices: old?.prices ?? null,
        },
        ...rest,
      ].slice(0, MAX_ENTRIES),
    );
  } catch (e) {
    console.warn("[tw] history record failed", e);
  }
}

export function twWatchResults(
  item: () => ParsedItem,
  results: () => ReadonlyArray<PricingResult | undefined>,
) {
  watch(results, (list) => {
    try {
      const rawText = item()?.rawText;
      if (!rawText) return;
      const top = list.filter((r): r is PricingResult => r != null).slice(0, 3);
      if (!top.length) return;
      const prices = top
        .map(
          (r) =>
            `${r.priceAmount} ${CURRENCY_NAME[r.priceCurrency] ?? r.priceCurrency}`,
        )
        .join(" / ");
      if (!twHistory.value.some((e) => e.rawText === rawText)) return;
      save(
        twHistory.value.map((e) =>
          e.rawText === rawText ? { ...e, prices } : e,
        ),
      );
    } catch (e) {
      console.warn("[tw] history price update failed", e);
    }
  });
}

export function twClearHistory() {
  save([]);
}

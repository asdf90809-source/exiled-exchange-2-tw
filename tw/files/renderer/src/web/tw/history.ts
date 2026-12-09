// 查價歷史（繁中版限定）：記住最近 20 件查過的物品與最低售價
import { shallowRef, watch } from "vue";
import type { ParsedItem } from "@/parser";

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

type Listing = { priceAmount: number; priceCurrency: string } | undefined;
type BulkListing = { exchangeAmount: number; itemAmount: number } | undefined;
const BULK_CURRENCY: Record<string, string> = {
  xchgExalted: "exalted",
  xchgChaos: "chaos",
  xchgStable: "divine",
};
const fmt = (amount: number, currency: string) =>
  `${Number(amount.toFixed(2))} ${CURRENCY_NAME[currency] ?? currency}`;

/** 一般查價結果 → 最低 3 筆價格文字 */
export function twFromListing(list: ReadonlyArray<Listing>): string[] {
  return list
    .filter((r) => r != null)
    .slice(0, 3)
    .map((r) => fmt(r!.priceAmount, r!.priceCurrency));
}

/** 通貨交換結果 → 最低 3 筆單價文字 */
export function twFromBulk(
  list: ReadonlyArray<BulkListing>,
  selected: string,
): string[] {
  return list
    .filter((r) => r != null && r.itemAmount > 0)
    .slice(0, 3)
    .map((r) =>
      fmt(
        r!.exchangeAmount / r!.itemAmount,
        BULK_CURRENCY[selected] ?? selected,
      ),
    );
}

export function twWatchResults(item: () => ParsedItem, prices: () => string[]) {
  watch(prices, (top) => {
    try {
      const rawText = item()?.rawText;
      if (!rawText || !top.length) return;
      const text = top.join(" / ");
      const entry = twHistory.value.find((e) => e.rawText === rawText);
      if (!entry || entry.prices === text) return;
      save(
        twHistory.value.map((e) =>
          e.rawText === rawText ? { ...e, prices: text } : e,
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

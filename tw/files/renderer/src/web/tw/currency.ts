// 通貨顯示名稱與換算（繁中版限定）：交易站代碼（divine、exalted…）→ 遊戲內名稱與神聖石價值
import { ITEM_BY_REF, TRADE_TAG_TO_REF } from "@/assets/data";
import { AppConfig } from "@/web/Config";
import { usePoeninja } from "@/web/background/Prices";

declare module "vue" {
  interface ComponentCustomProperties {
    $twCur: (tag: string) => string;
  }
}

const nameCache = new Map<string, string>();

/** 交易站通貨代碼 → 目前語言的物品名稱；查不到時原樣回傳 */
export function twCurrencyName(tag: string): string {
  const key = `${AppConfig().language}:${tag}`;
  let name = nameCache.get(key);
  if (name == null) {
    const ref = TRADE_TAG_TO_REF.get(tag === "div" ? "divine" : tag);
    name = (ref && ITEM_BY_REF("ITEM", ref)?.[0]?.name) || tag;
    nameCache.set(key, name);
  }
  return name;
}

/** 某數量的通貨值多少神聖石（poe.ninja 沒資料時回傳 undefined） */
export function twToDivine(amount: number, tag: string): number | undefined {
  if (tag === "divine") return amount;
  const ref = TRADE_TAG_TO_REF.get(tag);
  if (!ref) return undefined;
  const price = usePoeninja().findPriceByQuery({ ns: "ITEM", name: ref });
  return price ? amount * price.primaryValue : undefined;
}

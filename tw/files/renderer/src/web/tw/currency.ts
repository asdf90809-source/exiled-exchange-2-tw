// 通貨顯示名稱與換算（繁中版限定）：交易站代碼（divine、exalted…）→ 遊戲內名稱與神聖石價值
import { ITEM_BY_REF, TRADE_TAG_TO_REF } from "@/assets/data";
import { AppConfig } from "@/web/Config";
import { usePoeninja } from "@/web/background/Prices";

declare module "vue" {
  interface ComponentCustomProperties {
    $twCur: (tag: string) => string;
    $twLeague: (name: string) => string;
    $twDivToChaos: (amount: number) => string;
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

let chaosRate: { at: number; div?: number } = { at: 0 };

/** 神聖石數量換算成混沌石，例「≈ 62 混沌石」；沒資料回傳空字串。
 *  匯率每 60 秒才重查一次（poe.ninja 資料本來就是定時更新，不必每列都搜尋） */
export function twDivToChaos(amount: number): string {
  if (Date.now() - chaosRate.at > 60_000) {
    chaosRate = { at: Date.now(), div: twToDivine(1, "chaos") };
  }
  const per = chaosRate.div;
  if (!per || !(amount > 0)) return "";
  const c = amount / per;
  return `≈ ${c >= 10 ? Math.round(c) : c.toFixed(1)} ${twCurrencyName("chaos")}`;
}

/** 聯盟名稱補中文說明（官方代號不能改，只在後面加註） */
export function twLeagueName(name: string): string {
  if (AppConfig().language !== "cmn-Hant") return name;
  if (name === "Standard") return "Standard（標準）";
  if (name === "Hardcore") return "Hardcore（專家）";
  if (/^(Hardcore|HC) /.test(name)) return `${name}（專家）`;
  return name;
}

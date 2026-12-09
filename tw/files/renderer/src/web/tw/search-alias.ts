// 市集搜尋強化（繁中版限定）：俗稱別名、英文原名、2 字中文即可搜尋
import {
  BaseType,
  ITEMS_ITERATOR,
  ITEM_BY_REF,
  ITEM_BY_TRANSLATED,
} from "@/assets/data";
import { AppConfig } from "@/web/Config";
import ALIASES from "./alias.json";

type Namespace = "GEM" | "UNIQUE" | "ITEM";
interface FindOpts {
  search: string;
  namespace: Namespace;
  itemNames: () => Generator<string>;
}
type Finder = (opts: FindOpts) => BaseType[] | false;

const MAX_RESULTS = 5;
const CJK = /[㐀-鿿]/;
const LATIN = /[a-z]/i;
const aliasTable = ALIASES as unknown as Record<string, string[] | string>;

// 英文原名清單，每個分類第一次用到時才建立
const refNameCache = new Map<Namespace, string[]>();
function refNames(ns: Namespace): string[] {
  let list = refNameCache.get(ns);
  if (!list) {
    const seen = new Set<string>();
    for (const item of ITEMS_ITERATOR(`": "${ns}"`)) {
      if (item.namespace === ns && item.refName && !seen.has(item.refName)) {
        seen.add(item.refName);
      }
    }
    list = [...seen];
    refNameCache.set(ns, list);
  }
  return list;
}

function collect(
  names: Iterable<string>,
  parts: string[],
  lookup: (name: string) => BaseType[] | undefined,
): BaseType[] | false {
  const out: BaseType[] = [];
  for (const name of names) {
    if (!name) continue;
    const lc = name.toLowerCase();
    if (parts.every((part) => lc.includes(part))) {
      out.push(...(lookup(name) ?? []));
      if (out.length > MAX_RESULTS) return false;
    }
  }
  return out;
}

export function twFindItems(opts: FindOpts, upstream: Finder) {
  const search = opts.search.trim();
  if (AppConfig().language !== "cmn-Hant" || !search) return upstream(opts);
  const key = search.toLowerCase();

  // 1. 俗稱（完全符合）
  const alias = aliasTable[key];
  if (Array.isArray(alias)) {
    const found = alias.flatMap(
      (ref) => ITEM_BY_REF(opts.namespace, ref) ?? [],
    );
    if (found.length) return found;
  }

  const parts = key.split(/\s+/).filter(Boolean);
  try {
    // 2. 中文：2 個字就開始搜尋（上游要 3 個字）
    if (CJK.test(search)) {
      if (search.length < 2) return false;
      return collect(opts.itemNames(), parts, (name) =>
        ITEM_BY_TRANSLATED(opts.namespace, name),
      );
    }
    // 3. 英文：比對英文原名
    if (LATIN.test(search)) {
      if (search.length < 3) return false;
      return collect(refNames(opts.namespace), parts, (ref) =>
        ITEM_BY_REF(opts.namespace, ref),
      );
    }
  } catch (e) {
    console.warn("[tw] item search fallback", e);
  }
  return upstream(opts);
}

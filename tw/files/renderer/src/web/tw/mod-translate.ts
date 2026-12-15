// 繁中版：把物品複製文字中「遊戲沒翻到的英文詞綴」逐行轉成官方繁中。
// 原理：英文詞綴 → 英文 stats 資料找到 ref → 同 ref 的繁中句型 → 填回原數值。
// 只讀本機資料檔，不連網、不碰遊戲。

type Matcher = { string: string; negate?: boolean };
type StatLine = { ref: string; matchers: Matcher[] };

export interface TwStatTables {
  en: Map<string, { ref: string; negate: boolean }>;
  zh: Map<string, Matcher[]>;
}

export interface TwModLine {
  text: string; // 顯示文字
  src?: string; // 原英文（有翻譯時才有）
  tag?: string; // 詞綴類型標籤
  ok: boolean; // false = 英文但查無翻譯
}

const SECTION = /\r?\n--------\r?\n/;
const NUM = /(?<![\d)])[+-]?\d+(?:\.\d+)?(?:\([^)]*\))?/g;
const CJK = /[㐀-鿿]/;
const SUFFIX = /\s*\((implicit|enchant|rune|crafted|fractured|desecrated|corrupted|mutated)\)$/i;
const UNSCALABLE = " — Unscalable Value";
const TAG: Record<string, string> = {
  implicit: "固定",
  enchant: "附魔",
  rune: "符文",
  crafted: "工藝",
  fractured: "破裂",
  desecrated: "褻瀆",
  corrupted: "汙染",
  mutated: "變異",
};

function* statLines(ndjson: string): Generator<StatLine> {
  for (const line of ndjson.split("\n")) {
    if (!line.trim()) continue;
    try {
      const o = JSON.parse(line);
      for (const s of o.stats ?? [o]) if (s?.ref && s.matchers) yield s;
    } catch {
      /* 壞行略過 */
    }
  }
}

export function twBuildTables(enNdjson: string, zhNdjson: string): TwStatTables {
  const en: TwStatTables["en"] = new Map();
  const zh: TwStatTables["zh"] = new Map();
  for (const s of statLines(enNdjson))
    for (const m of s.matchers)
      if (!en.has(m.string)) en.set(m.string, { ref: s.ref, negate: !!m.negate });
  for (const s of statLines(zhNdjson)) if (!zh.has(s.ref)) zh.set(s.ref, s.matchers);
  return { en, zh };
}

const count = (s: string) => s.split("#").length - 1;

// 回傳繁中；查不到回傳 undefined
export function twTranslateStat(text: string, t: TwStatTables): string | undefined {
  const vals: string[] = [];
  const all = text.replace(NUM, (m) => (vals.push(m), "#"));
  // 候選：全部數字當變數 → 各保留一個數字（如 "1 Added Passive"）→ 原文
  const cands: Array<[string, string[]]> = [[all, vals]];
  if (vals.length <= 3)
    vals.forEach((keep, k) => {
      let i = -1;
      cands.push([all.replace(/#/g, () => (++i === k ? keep : "#")), vals.filter((_, j) => j !== k)]);
    });
  cands.push([text, []]);

  for (const [cand, fill] of cands) {
    const hit = t.en.get(cand);
    const zms = hit && t.zh.get(hit.ref);
    if (!hit || !zms) continue;
    const m =
      zms.find((z) => !!z.negate === hit.negate && count(z.string) === fill.length) ??
      zms.find((z) => count(z.string) === fill.length);
    if (!m) continue;
    let i = 0;
    return m.string.replace(/#/g, () => fill[i++] ?? "#");
  }
  return undefined;
}

// 回傳「含有英文詞綴的區塊」翻譯結果；全部都是中文時回傳空陣列
export function twTranslateItemText(raw: string, t: TwStatTables): TwModLine[][] {
  const out: TwModLine[][] = [];
  for (const section of raw.split(SECTION).slice(1)) {
    const lines = section.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("{"));
    let translated = 0;
    const res: TwModLine[] = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (CJK.test(line)) {
        res.push({ text: line, ok: true });
        continue;
      }
      const tagKey = line.match(SUFFIX)?.[1]?.toLowerCase();
      const body = line.replace(SUFFIX, "").replace(UNSCALABLE, "");
      let zh = twTranslateStat(body, t);
      // 少數詞綴跨兩行
      if (!zh && i + 1 < lines.length && !CJK.test(lines[i + 1])) {
        const two = twTranslateStat(`${body}\n${lines[i + 1].replace(SUFFIX, "").trim()}`, t);
        if (two) {
          zh = two;
          i++;
        }
      }
      if (zh) translated++;
      res.push({
        text: zh ?? line,
        src: zh ? line : undefined,
        tag: tagKey ? TAG[tagKey] : undefined,
        ok: !!zh,
      });
    }
    if (translated) out.push(res);
  }
  return out;
}

let loading: Promise<TwStatTables | null> | undefined;
// 第一次用到才載入（約 2 MB 本機檔），之後重用
export function twLoadTables(): Promise<TwStatTables | null> {
  loading ??= (async () => {
    try {
      const get = async (lang: string) => {
        const r = await fetch(`${import.meta.env.BASE_URL}data/${lang}/stats.ndjson`);
        if (!r.ok) throw new Error(`${lang} ${r.status}`);
        return r.text();
      };
      const [en, zh] = await Promise.all([get("en"), get("cmn-Hant")]);
      return twBuildTables(en, zh);
    } catch (e) {
      console.warn("[tw] 詞綴翻譯表載入失敗", e);
      loading = undefined; // 下次再試
      return null;
    }
  })();
  return loading;
}

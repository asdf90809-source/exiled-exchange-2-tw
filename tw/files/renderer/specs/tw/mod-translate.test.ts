import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  twBuildTables,
  twTranslateItemText,
  twTranslateStat,
} from "@/web/tw/mod-translate";

const data = (lang: string) =>
  fs.readFileSync(path.resolve(__dirname, `../../public/data/${lang}/stats.ndjson`), "utf8");
const t = twBuildTables(data("en"), data("cmn-Hant"));

const WAYSTONE = [
  "物品種類: 換界石",
  "稀有度: 稀有",
  "Breeding Crosscut",
  "Waystone (Tier 15)",
  "--------",
  "Monster Level 79",
  "可用的復活數: 0",
  "物品稀有度: +11%",
  "--------",
  "物品等級: 79",
  "--------",
  "Area has patches of Shocked Ground",
  "-7% maximum Player Resistances",
  "25% more Monster Life",
  "Monsters have 214% increased Critical Hit Chance",
  "Monsters have +24% Critical Damage Bonus",
  "15% increased Monster Damage",
  "Monsters are Armoured",
  "Monsters Break Armour equal to 30% of Physical Damage dealt",
  "Monster have 101% increased Elemental Ailment Application",
  "--------",
  "已汙染",
].join("\r\n");

describe("tw 完整詞綴翻譯", () => {
  it("換界石英文詞綴全部轉成繁中、數值保留", () => {
    const secs = twTranslateItemText(WAYSTONE, t);
    expect(secs).toHaveLength(1);
    const lines = secs[0];
    expect(lines).toHaveLength(9);
    expect(lines.every((l) => l.ok && l.src)).toBe(true);
    expect(lines[1].text).toBe("玩家-7%最大抗性");
    expect(lines[2].text).toBe("25%更多怪物生命");
    expect(lines[3].text).toBe("增加214%怪物的暴擊率");
    for (const l of lines) expect(l.text).toMatch(/[一-鿿]/);
  });

  it("減少類詞綴用對應的繁中句型", () => {
    expect(twTranslateStat("Monsters have 10% reduced Critical Hit Chance", t)).toBe(
      "減少10%怪物的暴擊率",
    );
  });

  it("全中文物品不顯示區塊、查無翻譯保留英文", () => {
    expect(twTranslateItemText("稀有度: 稀有\n--------\n增加10%怪物的暴擊率", t)).toEqual([]);
    const [sec] = twTranslateItemText(
      "x\n--------\n+30% to Fire Resistance (rune)\nTotally Unknown Modifier",
      t,
    );
    expect(sec[0]).toMatchObject({ ok: true, tag: "符文", text: "+30%火焰抗性" });
    expect(sec[1]).toMatchObject({ ok: false, text: "Totally Unknown Modifier" });
  });
});

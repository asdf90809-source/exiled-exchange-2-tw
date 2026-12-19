/**
 * 流亡鑑價個人版:查價歷史(最近 50 筆,只存在本機 localStorage,不上傳)。
 * 記錄點:PoE2 掛單結果顯示時(TradeListing.vue,補丁掛載);顯示:設定 › 工具 › 查價歷史(EaHistory.vue)。
 * 不發任何網路請求,不影響交易站限流。
 */
import { shallowRef } from 'vue'

export interface EaHistoryEntry {
  /** 記錄時間(ms) */
  t: number
  /** 物品名(客戶端語言) */
  name: string
  icon?: string
  /** 最低掛單,例 `3 divine` */
  price: string
  /** 交易站總筆數 */
  total: number
  league?: string
}

const KEY = 'ea-price-history'
export const EA_HISTORY_MAX = 50
/** 同一件物品、同一價格在這段時間內重複出現(換排序、補抓頁數)不重記 */
const DEDUPE_MS = 60_000

function isEntry (v: unknown): v is EaHistoryEntry {
  const e = v as EaHistoryEntry
  return !!e && typeof e.t === 'number' && typeof e.name === 'string' && typeof e.price === 'string' && typeof e.total === 'number'
}

function load (): EaHistoryEntry[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter(isEntry).slice(0, EA_HISTORY_MAX) : []
  } catch {
    return []
  }
}

function save (list: EaHistoryEntry[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // 儲存空間滿或不可用:只保留在記憶體
  }
}

export const eaHistory = shallowRef<EaHistoryEntry[]>(typeof localStorage === 'undefined' ? [] : load())

export function eaRecord (e: Omit<EaHistoryEntry, 't'>, now = Date.now()): void {
  if (!e.name || !e.price) return
  const prev = eaHistory.value[0]
  if (prev && prev.name === e.name && prev.price === e.price && now - prev.t < DEDUPE_MS) return
  eaHistory.value = [{ ...e, t: now }, ...eaHistory.value].slice(0, EA_HISTORY_MAX)
  save(eaHistory.value)
}

export function eaClearHistory (): void {
  eaHistory.value = []
  save([])
}

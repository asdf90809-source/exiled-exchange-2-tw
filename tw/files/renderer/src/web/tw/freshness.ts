// 查價結果新鮮度（繁中版限定）：記錄每次真正向交易站查詢的時間，並提供「強制刷新」略過快取
import { shallowReactive } from "vue";

const fetchedAt = shallowReactive(new Map<string, number>());
const KEEP_MS = 60 * 60 * 1000;
let refreshRequested = false;
let skipFetchUntil = 0;

export function twMarkFetched(searchId: string | undefined) {
  if (!searchId) return;
  const now = Date.now();
  for (const [id, time] of fetchedAt)
    if (now - time > KEEP_MS) fetchedAt.delete(id);
  fetchedAt.set(searchId, now);
}

export function twFetchedAt(searchId: string | undefined) {
  return searchId ? fetchedAt.get(searchId) : undefined;
}

/** 使用者按下刷新：下一次搜尋（與其後 30 秒內的明細查詢）不使用快取 */
export function twRequestRefresh() {
  refreshRequested = true;
}

export function twSkipSearchCache() {
  if (!refreshRequested) return false;
  refreshRequested = false;
  skipFetchUntil = Date.now() + 30 * 1000;
  return true;
}

export function twSkipFetchCache() {
  return Date.now() < skipFetchUntil;
}

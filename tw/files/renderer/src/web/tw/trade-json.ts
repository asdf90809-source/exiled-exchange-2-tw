// 交易網站回應改為安全解析：回傳網頁（維護、防護驗證、閘道錯誤）時給中文說明，
// 不重試、不繞過，只把原因講清楚，並讓錯誤結果不進快取。
export async function twTradeJson(response: Response): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(twDescribe(response.status, text));
  }
}

function twDescribe(status: number, body: string): string {
  const title = /<title[^>]*>([^<]{0,80})/i.exec(body)?.[1]?.trim() ?? "";
  const cf =
    /cloudflare|cf-ray|just a moment|attention required/i.test(body);
  let why: string;
  if (status === 429) why = "查詢太頻繁，官方暫時限制，請稍候再查";
  else if (cf || status === 403)
    why = "官方網站防護驗證擋下，請按「瀏覽器」開啟交易網站通過驗證後再重試";
  else if (status >= 500)
    why = "官方伺服器暫時故障或維護中，請稍後重試";
  else if (status === 404) why = "找不到查詢網址，請確認設定中的聯盟與伺服器";
  else why = "官方回傳網頁而非資料，可能維護中";
  return `${why}（HTTP ${status || "?"}${title ? `：${title}` : ""}）`;
}

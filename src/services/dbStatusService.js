// src/services/dbStatusService.js

const DB_STATUS_GAS_URL =
  "https://script.google.com/macros/s/AKfycbzyvo8pE59kneyvd6DzO79QhFBhNAn6n9rD6ybQ90zJqAucESClHDfwzgYc8uShqnc/exec";
const DB_STATUS_CACHE_KEY = "TYM_DB_LATEST_TIME_CACHE";

let memoryDbStatusCache = null;

/**
 * 取得「資料庫最新時間」頁簽的服務與時間狀況 (代碼 4: AFC3.0, 5: 行動支付, 6: Node-RED, 7: MSSQL)
 * @param {Function} [onCacheHit] - 命中快取時的回呼
 * @param {boolean} [forceRefresh=false] - 是否強制重新抓取
 * @returns {Promise<Object>}
 */
export async function fetchDbLatestTime(onCacheHit, forceRefresh = false) {
  if (!forceRefresh && memoryDbStatusCache) {
    if (typeof onCacheHit === "function") onCacheHit(memoryDbStatusCache);
    return memoryDbStatusCache;
  }

  if (!forceRefresh) {
    try {
      const localStr = localStorage.getItem(DB_STATUS_CACHE_KEY);
      if (localStr) {
        const parsed = JSON.parse(localStr);
        memoryDbStatusCache = parsed;
        if (typeof onCacheHit === "function") onCacheHit(parsed);
      }
    } catch (e) {
      console.warn("[DbStatusService] 讀取本地快取略過:", e);
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    const url = new URL(DB_STATUS_GAS_URL);
    url.searchParams.append("action", "getDbLatestTime");
    url.searchParams.append("_t", Date.now().toString());

    const res = await fetch(url.toString(), {
      method: "GET",
      cache: "no-store",
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`HTTP 錯誤: ${res.status}`);
    }

    const json = await res.json();
    if (json.status === "success" && json.data) {
      memoryDbStatusCache = json.data;
      try {
        localStorage.setItem(DB_STATUS_CACHE_KEY, JSON.stringify(json.data));
      } catch (e) {}
      return json.data;
    }

    throw new Error(json?.message || "回傳資料庫最新時間結構不符合預期");
  } catch (error) {
    clearTimeout(timeoutId);
    console.error("[DbStatusService] 抓取資料庫最新時間異常:", error);
    if (memoryDbStatusCache) return memoryDbStatusCache;
    throw error;
  }
}

export function clearDbStatusCache() {
  memoryDbStatusCache = null;
  try {
    localStorage.removeItem(DB_STATUS_CACHE_KEY);
  } catch (e) {}
}
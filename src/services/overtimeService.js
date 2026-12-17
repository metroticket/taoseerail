// src/services/overtimeService.js

// 加班管理儀表板 GAS API 網址
const OVERTIME_GAS_URL = "https://script.google.com/macros/s/AKfycbzyvo8pE59kneyvd6DzO79QhFBhNAn6n9rD6ybQ90zJqAucESClHDfwzgYc8uShqnc/exec";
const OVERTIME_CACHE_KEY = "TYM_OVERTIME_DASHBOARD_CACHE";

/**
 * 統一發送 POST 請求至 GAS 的核心輔助函式
 * 使用 Content-Type: text/plain;charset=utf-8 可避免觸發 CORS OPTIONS 預檢阻擋
 * @param {Object} payload - 傳送至 GAS doPost 的 JSON 物件
 * @returns {Promise<Object>}
 */
async function postToOvertimeGas(payload) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000); // 12 秒逾時保護

  try {
    const res = await fetch(OVERTIME_GAS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`HTTP 錯誤: ${res.status}`);
    }

    return await res.json();
  } catch (error) {
    clearTimeout(timeoutId);
    console.error("[OvertimeService] POST 請求異常:", error);
    throw error;
  }
}

/**
 * 1. 取得加班管理儀表板彙總資料 (POST，含三層權限參數與專案類整體篩選)
 * @param {Object} options
 * @param {string} options.month - 月份格式，例如 "2026-12"
 * @param {string} [options.department="ALL"] - 課別篩選
 * @param {string} [options.projectType="ALL"] - 專案類篩選 ("ALL" | "P" | "R")
 * @param {string} [options.viewerEmpId=""] - 登入者工號
 * @param {string} [options.viewerDept=""] - 登入者單位
 * @param {string} [options.viewerRole="USER"] - 登入者權限 (ADMIN | SECTION | USER)
 * @param {Function} [options.onCacheHit] - 讀取到本地快取時的回呼函式
 * @param {boolean} [options.forceRefresh=false] - 是否強制略過快取
 * @returns {Promise<Object>}
 */
export async function fetchOvertimeDashboard({
  month,
  department = "ALL",
  projectType = "ALL",
  viewerEmpId = "",
  viewerDept = "",
  viewerRole = "USER",
  onCacheHit,
  forceRefresh = false
} = {}) {
  // 快取鍵值加入角色、工號與專案類別，防止切換帳號或篩選條件時讀到錯誤快取
  const cacheKey = `${OVERTIME_CACHE_KEY}_${viewerRole}_${viewerEmpId}_${month || "ALL"}_${department || "ALL"}_${projectType || "ALL"}`;

  // 若未強制更新，先嘗試讀取本地快取快照
  if (!forceRefresh) {
    try {
      const cachedStr = localStorage.getItem(cacheKey);
      if (cachedStr && typeof onCacheHit === "function") {
        onCacheHit(JSON.parse(cachedStr));
      }
    } catch (e) {
      console.warn("[OvertimeService] 讀取本地快取略過:", e);
    }
  }

  // 將身分、權限與專案類別參數完整帶給 GAS doPost
  const result = await postToOvertimeGas({
    action: "getOvertimeDashboard",
    month,
    department,
    projectType,
    viewerEmpId,
    viewerDept,
    viewerRole,
    timestamp: Date.now()
  });

  if (result && result.status === "success" && result.data) {
    try {
      localStorage.setItem(cacheKey, JSON.stringify(result.data));
    } catch (e) {}
    return result.data;
  }

  throw new Error(result?.message || "取得加班儀表板資料失敗");
}

/**
 * 2. 送出新增加班申報資料 (POST)
 * @param {Object} record - { employeeId, name, department, date, hours, reason }
 * @returns {Promise<Object>}
 */
export async function submitOvertimeRecord(record) {
  return await postToOvertimeGas({
    action: "createOvertimeRecord",
    ...record
  });
}

/**
 * 3. 清除加班資料本地快取
 * @param {string} [month]
 */
export function clearOvertimeCache(month) {
  try {
    Object.keys(localStorage).forEach((key) => {
      if (!key.startsWith(OVERTIME_CACHE_KEY)) return;
      if (!month || key.includes(`_${month}_`)) {
        localStorage.removeItem(key);
      }
    });
  } catch (e) {}
}
// src/services/odService.js 這是查詢人流的api

const PEOPLE_WHERE_API = "https://script.google.com/macros/s/AKfycbzyvo8pE59kneyvd6DzO79QhFBhNAn6n9rD6ybQ90zJqAucESClHDfwzgYc8uShqnc/exec";

function formatTimestamp_(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export async function fetchPeopleWhereData({ startTime, endTime, station = "all" }) {
  if (!startTime || !endTime) {
    throw new Error("必須提供 startTime 與 endTime");
  }

  const url = new URL(PEOPLE_WHERE_API);
  url.searchParams.append("action", "PEOPLEWHERE");
  url.searchParams.append("startTime", startTime.trim());
  url.searchParams.append("endTime", endTime.trim());

  if (station && station !== "all") {
    url.searchParams.append("station", station.trim());
  }

  try {
    const res = await fetch(url.toString());
    if (!res.ok) {
      throw new Error(`OD 查詢失敗，HTTP 狀態碼: ${res.status}`);
    }
    const result = await res.json();
    const fetchedAt = formatTimestamp_();
    const latestOdTime =
      result?.data?.updatedAt ||
      result?.updatedAt ||
      endTime.trim() ||
      fetchedAt;

    return {
      ...result,
      fetchedAt,
      latestOdTime
    };
  } catch (error) {
    console.error("fetchPeopleWhereData 連線異常:", error);
    throw error;
  }
}
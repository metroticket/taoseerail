<template>
  <div class="portal-cyber-wrapper">
    <!-- 背景科技網格與環境光暈 -->
    <div class="cyber-grid-bg"></div>
    <div class="ambient-glow glow-cyan"></div>
    <div class="ambient-glow glow-emerald"></div>

    <!-- 主內容容器 -->
    <div class="portal-container">
      <!-- 1. 頂部行控遙測狀態列 (Telemetry Header) -->
      <header class="portal-topbar">
        <div class="brand-cluster">
          <div class="brand-logo-box">
            <span class="pulse-core"></span>
            <span class="brand-code">TYM</span>
          </div>
          <div class="brand-text">
            <h1 class="system-title">桃園捷運票務大廳</h1>
            <p class="system-subtitle">TAOYUAN METRO OPERATIONS COMMAND PORTAL</p>
          </div>
        </div>

        <div class="telemetry-cluster">
          <!-- 即時數位時鐘 -->
          <div class="telemetry-chip clock-chip">
            <span class="chip-label">SYS TIME</span>
            <span class="chip-val mono-font">{{ currentTimeStr }}</span>
          </div>

          <!-- 連線與授權狀態 -->
          <div class="telemetry-chip auth-chip">
            <span class="status-dot online"></span>
            <span class="chip-val">{{ operatorName || '已授權同仁' }}</span>
          </div>

          <!-- 登出/鎖定按鈕 -->
          <button type="button" class="btn-cyber-logout" @click="$emit('logout')" title="鎖定系統">
            <span>🔒 鎖定</span>
          </button>
        </div>
      </header>

      <!-- 2. 系統戰情摘要快報列 -->
      <section class="status-ticker-bar">
        <div class="ticker-tag">SYSTEM ONLINE</div>
        <div class="ticker-content">
          目前接入路線：<strong class="text-purple">機場捷運線 (A1-A22)</strong>、
          <strong class="text-emerald">桃園綠線 (G01-G15b)</strong> ｜ 請選擇下方作業模組進入系統
        </div>
      </section>

      <!-- 3. 大廳即時全線運量總覽區塊 (純數據展示，點擊不跳轉) -->
      <section class="portal-live-telemetry">
        <div class="telemetry-section-header">
          <div class="ts-left">
            <span class="ts-icon">👥</span>
            <h2 class="ts-title">全線即時運量總覽</h2>
            <span v-if="flowData?.currentOperDateStr" class="ts-date-tag">
              營運日：{{ flowData.currentOperDateStr }}
              <template v-if="flowData.dataEndTime">（截至 {{ flowData.dataEndTime }}）</template>
            </span>
          </div>

          <div class="ts-right">
            <span class="sync-badge" :class="`badge-${syncStatus}`">
              <span class="sync-dot"></span>
              {{ syncStatus === 'syncing' ? '同步數據中...' : (syncStatus === 'error' ? '連線異常' : '每5分鐘自動同步') }}
            </span>
            <button
              type="button"
              class="btn-mini-refresh"
              :disabled="syncStatus === 'syncing'"
              @click="loadLobbyFlow"
              title="立即更新全線運量"
            >
              <span :class="{ 'spin-icon': syncStatus === 'syncing' }">🔄</span>
              {{ syncStatus === 'syncing' ? '更新中' : '更新' }}
            </button>
          </div>
        </div>

        <div class="lobby-kpi-grid">
          <!-- 左側：今日累計進站 -->
          <div class="lobby-kpi-box">
            <div class="kpi-top">
              <span class="kpi-label">今日累計進站</span>
              <span class="kpi-unit-tag">INBOUND</span>
            </div>
            <div class="kpi-number text-cyan">
              {{ formattedTodayIn }}
            </div>
            <div class="kpi-compare">
              <template v-if="rateInValue !== null">
                <span class="compare-label">較前期</span>
                <span :class="rateInValue >= 0 ? 'rate-up' : 'rate-down'">
                  {{ rateInValue >= 0 ? '+' : '' }}{{ flowData.totals.rateIn }}%
                </span>
              </template>
              <span v-else class="compare-label">等待數據同步...</span>
            </div>
          </div>

          <!-- 中間：今日累計出站 -->
          <div class="lobby-kpi-box">
            <div class="kpi-top">
              <span class="kpi-label">今日累計出站</span>
              <span class="kpi-unit-tag">OUTBOUND</span>
            </div>
            <div class="kpi-number text-purple-bright">
              {{ formattedTodayOut }}
            </div>
            <div class="kpi-compare">
              <template v-if="rateOutValue !== null">
                <span class="compare-label">較前期</span>
                <span :class="rateOutValue >= 0 ? 'rate-up' : 'rate-down'">
                  {{ rateOutValue >= 0 ? '+' : '' }}{{ flowData.totals.rateOut }}%
                </span>
              </template>
              <span v-else class="compare-label">等待數據同步...</span>
            </div>
          </div>

          <!-- 右側：全線進出總人次 -->
          <div class="lobby-kpi-box">
            <div class="kpi-top">
              <span class="kpi-label">全線總服務人次 (進+出)</span>
              <span class="kpi-unit-tag">TOTAL VOLUME</span>
            </div>
            <div class="kpi-number text-emerald-bright">
              {{ formattedTotalVolume }}
            </div>
            <div class="kpi-compare">
              <span class="compare-label">即時全線進出站加總統計</span>
            </div>
          </div>
        </div>
      </section>

      <!-- 4. 核心功能模組矩陣 (Bento Grid) -->
      <main class="modules-grid">
        <!-- 模組 1：即時運量戰情地圖 (主系統) -->
        <article 
          class="cyber-card card-cyan" 
          @click="navigateTo('map')"
        >
          <div class="card-corner-tl"></div>
          <div class="card-corner-br"></div>

          <div class="card-top-row">
            <span class="module-code"></span>
            <span class="module-status status-live">● LIVE 運行中</span>
          </div>

          <div class="card-icon-hero">🚇</div>

          <div class="card-body">
            <h2 class="card-title">即時運量與列車動態</h2>
            <p class="card-desc">
              全線雙軌列車即時模擬、各站進出站運量監控、活動人流專案追蹤與 OD 起訖旅次分析。
            </p>
          </div>

          <div class="card-metrics-strip">
            <div class="metric-pill">
              <span class="m-label">監控站點</span>
              <span class="m-val">23 站</span>
            </div>
            <div class="metric-pill">
              <span class="m-label">數據頻率</span>
              <span class="m-val">5 MIN</span>
            </div>
          </div>

          <div class="card-footer">
            <span class="enter-text">進入戰情地圖</span>
            <span class="enter-arrow">→</span>
          </div>
        </article>

        <!-- 模組 2：工單狀況與設備派工 -->
        <article 
          class="cyber-card card-amber" 
          @click="navigateTo('workorder')"
        >
          <div class="card-corner-tl"></div>
          <div class="card-corner-br"></div>

          <div class="card-top-row">
            <span class="module-code"></span>
            <span class="module-status status-ready">◆ 模組待開發</span>
          </div>

          <div class="card-icon-hero">🛠️</div>

          <div class="card-body">
            <h2 class="card-title">待開發</h2>
            <p class="card-desc">
              待開發123456
            </p>
          </div>

          <div class="card-metrics-strip">
            <div class="metric-pill">
              <span class="m-label">資料同步</span>
              <span class="m-val">123456</span>
            </div>
            <div class="metric-pill">
              <span class="m-label">檢視模式</span>
              <span class="m-val">看板 / 列表</span>
            </div>
          </div>

          <div class="card-footer">
            <span class="enter-text">123456</span>
            <span class="enter-arrow">→</span>
          </div>
        </article>

        <!-- 模組 3：每日工作日誌表 -->
        <article 
          class="cyber-card card-emerald" 
          @click="navigateTo('worklog')"
        >
          <div class="card-corner-tl"></div>
          <div class="card-corner-br"></div>

          <div class="card-top-row">
            <span class="module-code"></span>
            <span class="module-status status-ready">◆ 模組待開發</span>
          </div>

          <div class="card-icon-hero">📋</div>

          <div class="card-body">
            <h2 class="card-title">待開發</h2>
            <p class="card-desc">
              待開發123456
            </p>
          </div>

          <div class="card-metrics-strip">
            <div class="metric-pill">
              <span class="m-label">填報機制</span>
              <span class="m-val">快速表單</span>
            </div>
            <div class="metric-pill">
              <span class="m-label">報表匯出</span>
              <span class="m-val">自動歸檔</span>
            </div>
          </div>

          <div class="card-footer">
            <span class="enter-text">123456</span>
            <span class="enter-arrow">→</span>
          </div>
        </article>
      </main>

      <!-- 5. 底部系統版本與快捷擴充提示 -->
      <footer class="portal-footer">
        <span>TYM SMART TRANSIT SYSTEM v2.0</span>
        <span class="footer-sep">•</span>
        <span>授權有效期間：4 小時自動保護機制啟動中</span>
      </footer>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { fetchPassengerFlow } from '../services.js';

defineProps({
  operatorName: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['select-module', 'logout']);

const currentTimeStr = ref('');
let clockTimer = null;
let flowSyncTimer = null;

// 全線即時運量狀態
const syncStatus = ref('syncing');
const flowData = ref({
  totals: { sumTodayIn: 0, sumTodayOut: 0, rateIn: '', rateOut: '' },
  currentOperDateStr: '',
  dataEndTime: ''
});

const formattedTodayIn = computed(() => {
  const val = Number(flowData.value?.totals?.sumTodayIn);
  return val > 0 ? val.toLocaleString() : '--';
});

const formattedTodayOut = computed(() => {
  const val = Number(flowData.value?.totals?.sumTodayOut);
  return val > 0 ? val.toLocaleString() : '--';
});

const formattedTotalVolume = computed(() => {
  const inVal = Number(flowData.value?.totals?.sumTodayIn) || 0;
  const outVal = Number(flowData.value?.totals?.sumTodayOut) || 0;
  const sum = inVal + outVal;
  return sum > 0 ? sum.toLocaleString() : '--';
});

const rateInValue = computed(() => {
  const raw = flowData.value?.totals?.rateIn;
  if (raw === '' || raw === null || raw === undefined) return null;
  const num = Number(raw);
  return Number.isNaN(num) ? null : num;
});

const rateOutValue = computed(() => {
  const raw = flowData.value?.totals?.rateOut;
  if (raw === '' || raw === null || raw === undefined) return null;
  const num = Number(raw);
  return Number.isNaN(num) ? null : num;
});

async function loadLobbyFlow() {
  syncStatus.value = 'syncing';
  try {
    const res = await fetchPassengerFlow((cachedSnapshot) => {
      if (cachedSnapshot && cachedSnapshot.totals) {
        flowData.value = cachedSnapshot;
      }
    });
    if (res && res.totals) {
      flowData.value = res;
      syncStatus.value = 'success';
    } else {
      syncStatus.value = 'error';
    }
  } catch (err) {
    console.error('[PortalHomeView] 同步全線運量失敗:', err);
    syncStatus.value = 'error';
  }
}

function updateClock() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  currentTimeStr.value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function navigateTo(moduleKey) {
  emit('select-module', moduleKey);
}

onMounted(() => {
  updateClock();
  clockTimer = setInterval(updateClock, 1000);

  loadLobbyFlow();
  flowSyncTimer = setInterval(loadLobbyFlow, 5 * 60 * 1000);
});

onUnmounted(() => {
  if (clockTimer) clearInterval(clockTimer);
  if (flowSyncTimer) clearInterval(flowSyncTimer);
});
</script>

<style scoped>
/* ==================== 1. 科技戰情室底圖與網格 ==================== */
.portal-cyber-wrapper {
  position: relative;
  min-height: 100vh;
  width: 100%;
  background-color: #070d19;
  color: #f8fafc;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  overflow-x: hidden;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 22px 16px;
  box-sizing: border-box;
}

.cyber-grid-bg {
  position: fixed;
  inset: 0;
  background-image: 
    linear-gradient(to right, rgba(56, 189, 248, 0.06) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(56, 189, 248, 0.06) 1px, transparent 1px);
  background-size: 36px 36px;
  mask-image: radial-gradient(circle at 50% 45%, black 40%, transparent 90%);
  -webkit-mask-image: radial-gradient(circle at 50% 45%, black 40%, transparent 90%);
  pointer-events: none;
  z-index: 0;
}

.ambient-glow {
  position: fixed;
  border-radius: 50%;
  filter: blur(110px);
  opacity: 0.28;
  pointer-events: none;
  z-index: 0;
}
.glow-cyan { width: 420px; height: 420px; background: #0284c7; top: -100px; left: -80px; }
.glow-emerald { width: 380px; height: 380px; background: #059669; bottom: -100px; right: -60px; }

.portal-container {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 1140px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ==================== 2. 頂部遙測列 ==================== */
.portal-topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  background: rgba(15, 23, 42, 0.85);
  backdrop-filter: blur(14px);
  border: 1px solid rgba(56, 189, 248, 0.25);
  border-radius: 14px;
  padding: 14px 22px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.brand-cluster { display: flex; align-items: center; gap: 14px; }

.brand-logo-box {
  position: relative;
  width: 46px;
  height: 46px;
  border-radius: 10px;
  background: linear-gradient(135deg, rgba(14, 165, 233, 0.25), rgba(16, 185, 129, 0.25));
  border: 1px solid rgba(56, 189, 248, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 16px rgba(56, 189, 248, 0.25);
}

.brand-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-weight: 900;
  font-size: 15px;
  letter-spacing: 1px;
  color: #38bdf8;
}

.pulse-core {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 8px #10b981;
  animation: pulse-blink 2s infinite;
}

.system-title { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: 0.8px; color: #f8fafc; }
.system-subtitle {
  margin: 3px 0 0 0;
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 1.5px;
  color: #38bdf8;
  opacity: 0.85;
}

.telemetry-cluster { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }

.telemetry-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(7, 13, 25, 0.7);
  border: 1px solid rgba(148, 163, 184, 0.2);
  padding: 7px 12px;
  border-radius: 8px;
  font-size: 12px;
}

.chip-label { font-size: 10px; font-weight: 700; color: #64748b; letter-spacing: 0.8px; }
.chip-val { color: #e2e8f0; font-weight: 700; }
.mono-font { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #38bdf8; }

.status-dot.online { width: 8px; height: 8px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px #10b981; }

.btn-cyber-logout {
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(239, 68, 68, 0.4);
  color: #fca5a5;
  padding: 7px 12px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s ease;
}
.btn-cyber-logout:hover { background: rgba(239, 68, 68, 0.25); border-color: #f87171; color: #ffffff; }

/* ==================== 3. 戰情狀態快報列 ==================== */
.status-ticker-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-left: 3px solid #38bdf8;
  border-radius: 8px;
  padding: 9px 16px;
  font-size: 13px;
  color: #cbd5e1;
}

.ticker-tag {
  background: rgba(56, 189, 248, 0.15);
  border: 1px solid rgba(56, 189, 248, 0.4);
  color: #38bdf8;
  font-family: monospace;
  font-size: 10px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 4px;
  white-space: nowrap;
}

.text-purple { color: #c084fc; }
.text-emerald { color: #34d399; }

/* ==================== 4. 大廳全線即時運量總覽區塊 (純展示無點擊跳轉) ==================== */
.portal-live-telemetry {
  background: linear-gradient(145deg, rgba(15, 23, 42, 0.92), rgba(11, 19, 35, 0.96));
  backdrop-filter: blur(14px);
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 16px;
  padding: 16px 20px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(56, 189, 248, 0.15);
}

.telemetry-section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
}

.ts-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.ts-icon { font-size: 18px; }
.ts-title { margin: 0; font-size: 16px; font-weight: 800; color: #f8fafc; letter-spacing: 0.5px; }

.ts-date-tag {
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #94a3b8;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.08);
  padding: 2px 8px;
  border-radius: 6px;
}

.ts-right { display: flex; align-items: center; gap: 8px; }

.sync-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 8px;
}
.badge-success {
  background: rgba(16, 185, 129, 0.12);
  color: #34d399;
  border: 1px solid rgba(16, 185, 129, 0.35);
}
.badge-syncing {
  background: rgba(245, 158, 11, 0.12);
  color: #fbbf24;
  border: 1px solid rgba(245, 158, 11, 0.35);
}
.badge-error {
  background: rgba(239, 68, 68, 0.12);
  color: #f87171;
  border: 1px solid rgba(239, 68, 68, 0.35);
}

.sync-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.btn-mini-refresh {
  background: rgba(56, 189, 248, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.4);
  color: #38bdf8;
  font-size: 11px;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 8px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: all 0.2s ease;
}
.btn-mini-refresh:hover:not(:disabled) {
  background: #38bdf8;
  color: #0f172a;
}
.btn-mini-refresh:disabled { opacity: 0.6; cursor: not-allowed; }

.spin-icon {
  display: inline-block;
  animation: spin 1s linear infinite;
}
@keyframes spin { 100% { transform: rotate(360deg); } }

.lobby-kpi-grid {
  display: grid;
  grid-template-columns: 1fr 1fr 1.1fr;
  gap: 14px;
}

.lobby-kpi-box {
  background: rgba(7, 13, 25, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  padding: 14px 18px;
  cursor: default;
  user-select: none;
}

.kpi-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}
.kpi-label { font-size: 13px; font-weight: 700; color: #94a3b8; }
.kpi-unit-tag {
  font-size: 9px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #64748b;
  letter-spacing: 0.8px;
}

.kpi-number {
  font-size: 32px;
  font-weight: 900;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 0.5px;
  line-height: 1.15;
}
.text-cyan { color: #38bdf8; text-shadow: 0 0 18px rgba(56, 189, 248, 0.25); }
.text-purple-bright { color: #c084fc; text-shadow: 0 0 18px rgba(192, 132, 252, 0.25); }
.text-emerald-bright { color: #34d399; text-shadow: 0 0 18px rgba(52, 211, 153, 0.22); }

.kpi-compare {
  margin-top: 6px;
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.compare-label { color: #64748b; font-weight: 600; }
.rate-up { color: #f87171; font-weight: 800; font-family: monospace; }
.rate-down { color: #34d399; font-weight: 800; font-family: monospace; }

/* ==================== 5. 三大功能卡片矩陣 ==================== */
.modules-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 18px;
}

.cyber-card {
  position: relative;
  background: linear-gradient(155deg, rgba(15, 23, 42, 0.92), rgba(9, 15, 28, 0.96));
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 16px;
  cursor: pointer;
  overflow: hidden;
  transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), border-color 0.25s ease, box-shadow 0.25s ease;
}

.cyber-card:hover { transform: translateY(-5px); }
.card-cyan:hover { border-color: #38bdf8; box-shadow: 0 16px 36px rgba(0, 0, 0, 0.6), 0 0 24px rgba(56, 189, 248, 0.25); }
.card-amber:hover { border-color: #fbbf24; box-shadow: 0 16px 36px rgba(0, 0, 0, 0.6), 0 0 24px rgba(251, 191, 36, 0.22); }
.card-emerald:hover { border-color: #34d399; box-shadow: 0 16px 36px rgba(0, 0, 0, 0.6), 0 0 24px rgba(52, 211, 153, 0.22); }

.card-corner-tl, .card-corner-br {
  position: absolute;
  width: 12px;
  height: 12px;
  pointer-events: none;
  transition: all 0.25s ease;
}
.card-corner-tl { top: 8px; left: 8px; border-top: 2px solid rgba(255, 255, 255, 0.25); border-left: 2px solid rgba(255, 255, 255, 0.25); }
.card-corner-br { bottom: 8px; right: 8px; border-bottom: 2px solid rgba(255, 255, 255, 0.25); border-right: 2px solid rgba(255, 255, 255, 0.25); }
.card-cyan:hover .card-corner-tl, .card-cyan:hover .card-corner-br { border-color: #38bdf8; }
.card-amber:hover .card-corner-tl, .card-amber:hover .card-corner-br { border-color: #fbbf24; }
.card-emerald:hover .card-corner-tl, .card-emerald:hover .card-corner-br { border-color: #34d399; }

.card-top-row { display: flex; justify-content: space-between; align-items: center; }
.module-code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 700; color: #64748b; letter-spacing: 1px; }

.module-status { font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 999px; letter-spacing: 0.5px; }
.status-live { background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.4); }
.status-ready { background: rgba(16, 185, 129, 0.12); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35); }

.card-icon-hero {
  width: 50px;
  height: 50px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
}

.card-title { margin: 0 0 6px 0; font-size: 18px; font-weight: 800; color: #f8fafc; letter-spacing: 0.4px; }
.card-desc { margin: 0; font-size: 13px; line-height: 1.55; color: #94a3b8; }

.card-metrics-strip { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.metric-pill {
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 8px;
  padding: 7px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.m-label { font-size: 10px; color: #64748b; font-weight: 600; }
.m-val { font-size: 13px; font-weight: 800; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #e2e8f0; }

.card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 13px;
  font-weight: 700;
  color: #cbd5e1;
}
.card-cyan:hover .card-footer { color: #38bdf8; }
.card-amber:hover .card-footer { color: #fbbf24; }
.card-emerald:hover .card-footer { color: #34d399; }
.enter-arrow { transition: transform 0.2s ease; }
.cyber-card:hover .enter-arrow { transform: translateX(4px); }

/* ==================== 6. 底部列與動畫 ==================== */
.portal-footer {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 10px;
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #64748b;
  padding-top: 2px;
}

@keyframes pulse-blink {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.85); }
}

/* ==================== 7. 手機與平板 RWD ==================== */
@media screen and (max-width: 960px) {
  .lobby-kpi-grid {
    grid-template-columns: 1fr;
  }
  .modules-grid {
    grid-template-columns: 1fr;
  }
  .portal-cyber-wrapper {
    align-items: flex-start;
  }
  .system-title { font-size: 17px; }
  .kpi-number { font-size: 26px; }
}
</style>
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

      <!-- 3. 大廳即時全線運量總覽區塊 -->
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
              @click="refreshAllLobbyTelemetry(true)"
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

      <!-- 4. 目前資料狀況與基礎服務燈號區塊 -->
      <section class="portal-data-status-panel">
        <div class="telemetry-section-header">
          <div class="ts-left">
            <span class="ts-icon">🛰️</span>
            <h2 class="ts-title">目前資料狀況</h2>
            <span class="ts-date-tag">
              最新資料時間：{{ latestTableTimestamp }}
            </span>
          </div>

          <div class="ts-right">
            <span v-if="restartFeedback" class="restart-toast">
              {{ restartFeedback }}
            </span>
            <button
              type="button"
              class="btn-mini-refresh"
              :disabled="isHealthLoading"
              @click="fetchSystemHealthStatus(true)"
              title="重新檢查服務與資料表狀態"
            >
              <span :class="{ 'spin-icon': isHealthLoading }">🔄</span>
              {{ isHealthLoading ? '偵測中...' : '刷新狀態' }}
            </button>
          </div>
        </div>

        <div class="data-status-layout">
          <!-- 左側：3 種獨立服務狀況 + Node-RED 重啟按鈕 -->
          <div class="service-lamps-col">
            <!-- 1. 各資料狀況 -->
            <div class="service-lamp-card" :class="`lamp-border-${systemHealth.dataStatus.status}`">
              <div class="lamp-left">
                <span class="service-beacon" :class="`beacon-${systemHealth.dataStatus.status}`"></span>
                <div class="lamp-info">
                  <div class="lamp-title">1. 各資料狀況</div>
                  <div class="lamp-sub">{{ systemHealth.dataStatus.detail }}</div>
                </div>
              </div>
              <div class="lamp-right">
                <span class="lamp-status-pill" :class="`pill-${systemHealth.dataStatus.status}`">
                  {{ systemHealth.dataStatus.statusText }}
                </span>
              </div>
            </div>

            <!-- 2. NODERED 服務狀況 (含重啟服務按鈕) -->
            <div class="service-lamp-card" :class="`lamp-border-${systemHealth.nodeRed.status}`">
              <div class="lamp-left">
                <span class="service-beacon" :class="`beacon-${systemHealth.nodeRed.status}`"></span>
                <div class="lamp-info">
                  <div class="lamp-title">2. Node-RED 服務狀況</div>
                  <div class="lamp-sub">最新心跳：{{ systemHealth.nodeRed.lastHeartbeat }}</div>
                </div>
              </div>
              <div class="lamp-right lamp-actions-stack">
                <span class="lamp-status-pill" :class="`pill-${systemHealth.nodeRed.status}`">
                  {{ systemHealth.nodeRed.statusText }}
                </span>
                <button
                  type="button"
                  class="btn-restart-nodered"
                  :disabled="isRestartingNodeRed"
                  @click="handleRestartNodeRed"
                  title="發送指令至 GAS 觸發 Node-RED 重啟"
                >
                  <span :class="{ 'spin-icon': isRestartingNodeRed }">⚡</span>
                  {{ isRestartingNodeRed ? '指令發送中...' : '重啟服務' }}
                </button>
              </div>
            </div>

            <!-- 3. MSSQL 服務狀況 -->
            <div class="service-lamp-card" :class="`lamp-border-${systemHealth.mssql.status}`">
              <div class="lamp-left">
                <span class="service-beacon" :class="`beacon-${systemHealth.mssql.status}`"></span>
                <div class="lamp-info">
                  <div class="lamp-title">3. MSSQL 服務狀況</div>
                  <div class="lamp-sub">連線延遲：{{ systemHealth.mssql.latency }}</div>
                </div>
              </div>
              <div class="lamp-right">
                <span class="lamp-status-pill" :class="`pill-${systemHealth.mssql.status}`">
                  {{ systemHealth.mssql.statusText }}
                </span>
              </div>
            </div>
          </div>

          <!-- 右側：各資料表狀態一覽 -->
          <div class="tables-status-col">
            <div class="tables-header-row">
              <span>資料表名稱</span>
              <span>最新資料時間</span>
              <span class="text-right">狀態</span>
            </div>

            <div class="tables-list">
              <div
                v-for="tbl in systemHealth.tables"
                :key="tbl.tableName"
                class="table-status-row"
              >
                <div class="tbl-name-cell">
                  <span class="tbl-code">{{ tbl.tableName }}</span>
                  <span class="tbl-desc">{{ tbl.label }}</span>
                </div>
                <div class="tbl-time-cell mono-font">{{ tbl.updatedAt }}</div>
                <div class="tbl-badge-cell">
                  <span class="tbl-pill" :class="`tbl-${tbl.status}`">
                    ● {{ tbl.statusText }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 5. 核心功能模組矩陣 -->
      <main class="modules-grid">
        <!-- 模組 1：即時運量戰情地圖 -->
        <article class="cyber-card card-cyan" @click="navigateTo('map')">
          <div class="card-corner-tl"></div>
          <div class="card-corner-br"></div>

          <div class="card-top-row">
            <span class="module-code">MOD // 01</span>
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

        <!-- 模組 2：加班資料管理 -->
        <article class="cyber-card card-purple" @click="navigateTo('overtime')">
          <div class="card-corner-tl"></div>
          <div class="card-corner-br"></div>

          <div class="card-top-row">
            <span class="module-code">MOD // 02</span>
            <span class="module-status status-ready">◆ 模組就緒</span>
          </div>

          <div class="card-icon-hero">⏱️</div>

          <div class="card-body">
            <h2 class="card-title">加班資料管理</h2>
            <p class="card-desc">
              同仁加班時數申報、輪值加班統計、專案支援紀錄彙整與月度時數核對查詢。
            </p>
          </div>

          <div class="card-metrics-strip">
            <div class="metric-pill">
              <span class="m-label">資料狀況</span>
              <span class="m-val">{{ overtimeLatestDate }}</span>
            </div>
            <div class="metric-pill">
              <span class="m-label">統計維度</span>
              <span class="m-val">個人 / 單位</span>
            </div>
          </div>

          <div class="card-footer">
            <span class="enter-text">進入加班資料</span>
            <span class="enter-arrow">→</span>
          </div>
        </article>

        <!-- 模組 3：每日工作日誌表 -->
        <article class="cyber-card card-emerald" @click="navigateTo('worklog')">
          <div class="card-corner-tl"></div>
          <div class="card-corner-br"></div>

          <div class="card-top-row">
            <span class="module-code">MOD // 03</span>
            <span class="module-status status-ready">◆ 模組就緒</span>
          </div>

          <div class="card-icon-hero">📋</div>

          <div class="card-body">
            <h2 class="card-title">每日工作日誌表</h2>
            <p class="card-desc">
              值班交接事項登錄、巡檢重點彙整、異常事件備忘及自動產出標準化日誌報表。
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
            <span class="enter-text">填寫 / 查詢日誌</span>
            <span class="enter-arrow">→</span>
          </div>
        </article>
      </main>

      <!-- 6. 底部系統版本與快捷擴充提示 -->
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
import { fetchHourlyFlowData } from '../services/hourlyService.js';
import { fetchPeopleWhereData } from '../services/odService.js';
import { fetchOvertimeDashboard } from '../services/overtimeService.js';

const props = defineProps({
  operatorName: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['select-module', 'logout']);

const GAS_SYSTEM_API_URL = "https://script.google.com/macros/s/AKfycbzyvo8pE59kneyvd6DzO79QhFBhNAn6n9rD6ybQ90zJqAucESClHDfwzgYc8uShqnc/exec";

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

// 加班資料最新日期 (YYYY-MM-DD)
const overtimeLatestDate = ref('--');

// 系統資料與服務狀態
const isHealthLoading = ref(false);
const isRestartingNodeRed = ref(false);
const restartFeedback = ref('');

const systemHealth = ref({
  latestDataTimestamp: '--',
  dataStatus: {
    status: 'online',
    statusText: '資料正常',
    detail: '全部資料表皆於排程時限內更新'
  },
  nodeRed: {
    status: 'online',
    statusText: '服務正常',
    lastHeartbeat: '--'
  },
  mssql: {
    status: 'online',
    statusText: '連線正常',
    latency: '--'
  },
  tables: [
    {
      tableName: 'Flow_Summary',
      label: '15分鐘即時運量彙總表',
      updatedAt: '--',
      status: 'ok',
      statusText: '最新同步'
    },
    {
      tableName: 'Hourly_Flow',
      label: '各站分時進出站明細表',
      updatedAt: '--',
      status: 'ok',
      statusText: '最新同步'
    },
    {
      tableName: 'OD_Matrix',
      label: '起訖站旅次分佈資料表',
      updatedAt: '--',
      status: 'ok',
      statusText: '最新同步'
    }
  ]
});

function formatNowMinute_(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function extractHourLabel_(item) {
  if (!item || typeof item !== 'object') return '';
  return String(
    item.hour ?? item.time ?? item.label ?? item.slot ?? item.period ?? ''
  ).trim();
}

function formatDataTableTime_(rawVal, fallbackDate = '') {
  const s = String(rawVal ?? '').trim();
  if (!s || s === 'undefined' || s === 'null' || s === '--') return '';

  const fullMatch = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})[T\s]+(\d{1,2}:\d{2})/);
  if (fullMatch) {
    const [, y, m, d, hm] = fullMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')} ${hm.padStart(5, '0')}`;
  }

  const timeMatch = s.match(/^(\d{1,2}:\d{2})/);
  if (timeMatch) {
    const hm = timeMatch[1].padStart(5, '0');
    const datePart = String(fallbackDate || '').trim().replace(/\//g, '-').slice(0, 10);
    return datePart ? `${datePart} ${hm}` : hm;
  }

  const dateMatch = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (dateMatch) {
    const [, y, m, d] = dateMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  return '';
}

function formatDateOnly_(rawVal, fallbackMonth = '') {
  const s = String(rawVal ?? '').trim();
  if (s && s !== 'undefined' && s !== 'null' && s !== '--') {
    const fullDateMatch = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (fullDateMatch) {
      const [, y, m, d] = fullDateMatch;
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    const shortDateMatch = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
    if (shortDateMatch && fallbackMonth) {
      const yearPart = String(fallbackMonth).slice(0, 4);
      if (/^\d{4}$/.test(yearPart)) {
        return `${yearPart}-${shortDateMatch[1].padStart(2, '0')}-${shortDateMatch[2].padStart(2, '0')}`;
      }
    }
  }

  const m = String(fallbackMonth ?? '').trim();
  const monthMatch = m.match(/(\d{4})[-/](\d{1,2})/);
  if (monthMatch) {
    return `${monthMatch[1]}-${monthMatch[2].padStart(2, '0')}-01`;
  }
  return '';
}

function setTableTime_(tableName, timeStr, status = 'ok', statusText = '最新同步', fallbackDate = '') {
  const formatted = formatDataTableTime_(timeStr, fallbackDate);
  if (!formatted) return;
  const target = systemHealth.value.tables.find(t => t.tableName === tableName);
  if (target) {
    target.updatedAt = formatted;
    target.status = status;
    target.statusText = statusText;
  }
}

const latestTableTimestamp = computed(() => {
  const times = systemHealth.value.tables
    .map(t => String(t.updatedAt || '').trim())
    .filter(t => t && t !== '--' && !t.includes('undef'));

  if (times.length === 0) {
    return systemHealth.value.latestDataTimestamp || '--';
  }

  return times.slice().sort((a, b) => {
    const ta = Date.parse(a.replace(' ', 'T'));
    const tb = Date.parse(b.replace(' ', 'T'));
    if (!Number.isNaN(ta) && !Number.isNaN(tb)) return tb - ta;
    return b.localeCompare(a);
  })[0];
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

function applyOvertimeLatestDate_(data) {
  if (!data) return;
  const activeMonth = data.selectedMonth || (Array.isArray(data.availableMonths) ? data.availableMonths[0] : '');
  const newestRecordDate = Array.isArray(data.recentRecords) && data.recentRecords.length > 0
    ? data.recentRecords[0]?.date
    : '';
  const formatted =
    formatDateOnly_(data.latestDataTimestamp, activeMonth) ||
    formatDateOnly_(newestRecordDate, activeMonth) ||
    formatDateOnly_(activeMonth);
  if (formatted) {
    overtimeLatestDate.value = formatted;
  }
}

async function loadOvertimeLatestDate(forceRefresh = false) {
  try {
    const data = await fetchOvertimeDashboard({
      department: 'ALL',
      projectType: 'ALL',
      viewerRole: 'ADMIN',
      forceRefresh,
      onCacheHit: (cachedData) => {
        applyOvertimeLatestDate_(cachedData);
      }
    });
    applyOvertimeLatestDate_(data);
  } catch (err) {
    console.warn('[PortalHomeView] 同步加班資料最新日期略過:', err);
  }
}

// 1. 載入全線運量 + 分時運量 (Flow_Summary & Hourly_Flow)
async function loadLobbyFlow(forceRefresh = false) {
  syncStatus.value = 'syncing';
  try {
    const res = await fetchPassengerFlow((cachedSnapshot) => {
      if (cachedSnapshot && cachedSnapshot.totals) {
        flowData.value = cachedSnapshot;
        const cachedFlowTime =
          formatDataTableTime_(cachedSnapshot.dataEndTime, cachedSnapshot.currentOperDateStr) ||
          formatDataTableTime_(cachedSnapshot.fetchedAt);
        setTableTime_('Flow_Summary', cachedFlowTime);
      }
    });

    if (res && res.totals) {
      flowData.value = res;
      syncStatus.value = 'success';
      const flowTime =
        formatDataTableTime_(res.dataEndTime, res.currentOperDateStr) ||
        formatDataTableTime_(res.fetchedAt) ||
        formatNowMinute_();
      setTableTime_('Flow_Summary', flowTime);
    } else {
      syncStatus.value = 'error';
      setTableTime_('Flow_Summary', formatNowMinute_(), 'error', '同步異常');
    }

    // 同步 Hourly_Flow 時間
    try {
      const hourlyData = await fetchHourlyFlowData((cachedHourly) => {
        const hoursArr = Array.isArray(cachedHourly?.hours) ? cachedHourly.hours : [];
        const lastHourLabel = extractHourLabel_(hoursArr[hoursArr.length - 1]);
        const hTime =
          formatDataTableTime_(cachedHourly?.latestHourlyTime, cachedHourly?.operDate) ||
          formatDataTableTime_(lastHourLabel, cachedHourly?.operDate) ||
          formatDataTableTime_(cachedHourly?.fetchedAt);
        setTableTime_('Hourly_Flow', hTime);
      }, forceRefresh);

      const hoursArr = Array.isArray(hourlyData?.hours) ? hourlyData.hours : [];
      const lastHourLabel = extractHourLabel_(hoursArr[hoursArr.length - 1]);
      const hTime =
        formatDataTableTime_(hourlyData?.latestHourlyTime, hourlyData?.operDate) ||
        formatDataTableTime_(lastHourLabel, hourlyData?.operDate) ||
        formatDataTableTime_(hourlyData?.fetchedAt) ||
        formatNowMinute_();
      setTableTime_('Hourly_Flow', hTime);
    } catch (e) {
      console.warn('[PortalHomeView] 同步 Hourly_Flow 時間略過:', e);
    }
  } catch (err) {
    console.error('[PortalHomeView] 同步全線運量失敗:', err);
    syncStatus.value = 'error';
    setTableTime_('Flow_Summary', formatNowMinute_(), 'error', '同步異常');
  }
}

// 2. 查詢系統狀態 + OD_Matrix 最新時間
async function fetchSystemHealthStatus(forceOdQuery = false) {
  isHealthLoading.value = true;
  try {
    const url = new URL(GAS_SYSTEM_API_URL);
    url.searchParams.append('action', 'getSystemStatus');
    url.searchParams.append('_t', Date.now().toString());

    const res = await fetch(url.toString(), { method: 'GET', cache: 'no-store' });
    const json = await res.json();

    if (json.status === 'success' && json.data) {
      const { tables, ...otherFields } = json.data;
      systemHealth.value = {
        ...systemHealth.value,
        ...otherFields,
        tables: systemHealth.value.tables.map(existing => {
          const incoming = Array.isArray(tables)
            ? tables.find(t => t.tableName === existing.tableName)
            : null;
          const cleanedIncomingTime = formatDataTableTime_(incoming?.updatedAt);
          return {
            ...existing,
            status: incoming?.status || existing.status,
            statusText: incoming?.statusText || existing.statusText,
            updatedAt: existing.updatedAt !== '--'
              ? existing.updatedAt
              : (cleanedIncomingTime || '--')
          };
        })
      };
    }

    // 以最近一小時區間查詢 OD_Matrix 時間
    const odTable = systemHealth.value.tables.find(t => t.tableName === 'OD_Matrix');
    if (forceOdQuery || !odTable || odTable.updatedAt === '--') {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const endHour = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:00`;
      const prev = new Date(now.getTime() - 60 * 60 * 1000);
      const startHour = `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-${pad(prev.getDate())} ${pad(prev.getHours())}:00`;

      const odRes = await fetchPeopleWhereData({
        startTime: startHour,
        endTime: endHour,
        station: 'all'
      });
      const odTime =
        formatDataTableTime_(odRes?.latestOdTime) ||
        formatDataTableTime_(odRes?.fetchedAt) ||
        formatNowMinute_(now);
      setTableTime_(
        'OD_Matrix',
        odTime,
        odRes?.status === 'error' ? 'error' : 'ok',
        odRes?.status === 'error' ? '同步異常' : '最新同步'
      );
    }
  } catch (err) {
    console.error('[PortalHomeView] 取得系統服務狀態失敗:', err);
  } finally {
    isHealthLoading.value = false;
  }
}

async function refreshAllLobbyTelemetry(forceRefresh = false) {
  await Promise.all([
    loadLobbyFlow(forceRefresh),
    fetchSystemHealthStatus(forceRefresh),
    loadOvertimeLatestDate(forceRefresh)
  ]);
}

async function handleRestartNodeRed() {
  const confirmed = window.confirm('確定要發送指令重啟 Node-RED 數據排程服務嗎？');
  if (!confirmed) return;

  isRestartingNodeRed.value = true;
  restartFeedback.value = '';

  try {
    const url = new URL(GAS_SYSTEM_API_URL);
    url.searchParams.append('action', 'restartNodeRed');
    url.searchParams.append('operator', props.operatorName || '操作員');
    url.searchParams.append('_t', Date.now().toString());

    const res = await fetch(url.toString(), { method: 'GET', cache: 'no-store' });
    const json = await res.json();

    if (json.status === 'success') {
      restartFeedback.value = `✅ ${json.message || '已寫入 Node-RED 重啟指令'}`;
      systemHealth.value.nodeRed.status = 'warn';
      systemHealth.value.nodeRed.statusText = '重啟排程中';
      systemHealth.value.nodeRed.lastHeartbeat = '等待服務重新連線...';
    } else {
      restartFeedback.value = `⚠️ ${json.message || '重啟指令發送失敗'}`;
    }
  } catch (err) {
    restartFeedback.value = '❌ 無法連線至 GAS 控制伺服器';
  } finally {
    isRestartingNodeRed.value = false;
    setTimeout(() => {
      restartFeedback.value = '';
    }, 5000);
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

  refreshAllLobbyTelemetry(false);

  flowSyncTimer = setInterval(() => {
    refreshAllLobbyTelemetry(true);
  }, 5 * 60 * 1000);
});

onUnmounted(() => {
  if (clockTimer) clearInterval(clockTimer);
  if (flowSyncTimer) clearInterval(flowSyncTimer);
});
</script>

<style scoped>
/* 原樣式維持不變 */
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

.portal-live-telemetry,
.portal-data-status-panel {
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

.ts-left { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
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

.restart-toast {
  font-size: 11.5px;
  font-weight: 700;
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.15);
  border: 1px solid rgba(16, 185, 129, 0.4);
  padding: 3px 10px;
  border-radius: 6px;
}

.sync-badge { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 8px; }
.badge-success { background: rgba(16, 185, 129, 0.12); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35); }
.badge-syncing { background: rgba(245, 158, 11, 0.12); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.35); }
.badge-error { background: rgba(239, 68, 68, 0.12); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.35); }

.sync-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }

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
.btn-mini-refresh:hover:not(:disabled) { background: #38bdf8; color: #0f172a; }
.btn-mini-refresh:disabled { opacity: 0.6; cursor: not-allowed; }

.spin-icon { display: inline-block; animation: spin 1s linear infinite; }
@keyframes spin { 100% { transform: rotate(360deg); } }

.lobby-kpi-grid { display: grid; grid-template-columns: 1fr 1fr 1.1fr; gap: 14px; }

.lobby-kpi-box {
  background: rgba(7, 13, 25, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  padding: 14px 18px;
  cursor: default;
  user-select: none;
}

.kpi-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.kpi-label { font-size: 13px; font-weight: 700; color: #94a3b8; }
.kpi-unit-tag { font-size: 9px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #64748b; letter-spacing: 0.8px; }

.kpi-number { font-size: 32px; font-weight: 900; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 0.5px; line-height: 1.15; }
.text-cyan { color: #38bdf8; text-shadow: 0 0 18px rgba(56, 189, 248, 0.25); }
.text-purple-bright { color: #c084fc; text-shadow: 0 0 18px rgba(192, 132, 252, 0.25); }
.text-emerald-bright { color: #34d399; text-shadow: 0 0 18px rgba(52, 211, 153, 0.22); }

.kpi-compare { margin-top: 6px; font-size: 12px; display: flex; align-items: center; gap: 6px; }
.compare-label { color: #64748b; font-weight: 600; }
.rate-up { color: #f87171; font-weight: 800; font-family: monospace; }
.rate-down { color: #34d399; font-weight: 800; font-family: monospace; }

.data-status-layout { display: grid; grid-template-columns: 360px 1fr; gap: 16px; align-items: stretch; }
.service-lamps-col { display: flex; flex-direction: column; gap: 10px; justify-content: space-between; }

.service-lamp-card {
  flex: 1;
  background: rgba(7, 13, 25, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  padding: 11px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.lamp-border-online { border-left: 3px solid #10b981; }
.lamp-border-warn { border-left: 3px solid #f59e0b; }
.lamp-border-offline { border-left: 3px solid #ef4444; }

.lamp-left { display: flex; align-items: center; gap: 11px; min-width: 0; }
.service-beacon { width: 11px; height: 11px; border-radius: 50%; flex-shrink: 0; }
.beacon-online { background: #10b981; box-shadow: 0 0 12px #10b981, 0 0 24px rgba(16, 185, 129, 0.5); animation: pulse-blink 2s infinite; }
.beacon-warn { background: #f59e0b; box-shadow: 0 0 12px #f59e0b; animation: pulse-blink 1.2s infinite; }
.beacon-offline { background: #ef4444; box-shadow: 0 0 12px #ef4444; }

.lamp-info { min-width: 0; }
.lamp-title { font-size: 13px; font-weight: 800; color: #f8fafc; }
.lamp-sub { font-size: 10.5px; color: #94a3b8; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lamp-right { flex-shrink: 0; }
.lamp-actions-stack { display: flex; flex-direction: column; align-items: flex-end; gap: 5px; }

.lamp-status-pill { font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 6px; white-space: nowrap; }
.pill-online { background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); }
.pill-warn { background: rgba(245, 158, 11, 0.15); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4); }
.pill-offline { background: rgba(239, 68, 68, 0.15); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.4); }

.btn-restart-nodered {
  background: rgba(245, 158, 11, 0.15);
  border: 1px solid rgba(245, 158, 11, 0.45);
  color: #fbbf24;
  font-size: 10.5px;
  font-weight: 800;
  padding: 3px 8px;
  border-radius: 6px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  transition: all 0.2s ease;
}
.btn-restart-nodered:hover:not(:disabled) { background: #f59e0b; color: #0f172a; box-shadow: 0 0 12px rgba(245, 158, 11, 0.45); }
.btn-restart-nodered:disabled { opacity: 0.6; cursor: not-allowed; }

.tables-status-col {
  background: rgba(7, 13, 25, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  justify-content: center;
}

.tables-header-row {
  display: grid;
  grid-template-columns: 1.8fr 1.1fr 0.8fr;
  font-size: 11px;
  font-weight: 700;
  color: #64748b;
  padding-bottom: 6px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.text-right { text-align: right; }
.tables-list { display: flex; flex-direction: column; gap: 8px; }
.table-status-row { display: grid; grid-template-columns: 1.8fr 1.1fr 0.8fr; align-items: center; padding: 9px 10px; border-radius: 8px; background: rgba(255, 255, 255, 0.025); font-size: 12px; }
.tbl-name-cell { display: flex; align-items: baseline; gap: 8px; overflow: hidden; }
.tbl-code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 800; color: #e2e8f0; font-size: 12px; }
.tbl-desc { font-size: 11px; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tbl-time-cell { font-size: 11.5px; color: #94a3b8; }
.tbl-badge-cell { text-align: right; }
.tbl-pill { display: inline-block; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; }
.tbl-ok { background: rgba(16, 185, 129, 0.14); color: #34d399; }
.tbl-delay { background: rgba(245, 158, 11, 0.14); color: #fbbf24; }
.tbl-error { background: rgba(239, 68, 68, 0.14); color: #f87171; }

.modules-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }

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
.card-purple:hover { border-color: #c084fc; box-shadow: 0 16px 36px rgba(0, 0, 0, 0.6), 0 0 24px rgba(192, 132, 252, 0.24); }
.card-emerald:hover { border-color: #34d399; box-shadow: 0 16px 36px rgba(0, 0, 0, 0.6), 0 0 24px rgba(52, 211, 153, 0.22); }

.card-corner-tl, .card-corner-br { position: absolute; width: 12px; height: 12px; pointer-events: none; transition: all 0.25s ease; }
.card-corner-tl { top: 8px; left: 8px; border-top: 2px solid rgba(255, 255, 255, 0.25); border-left: 2px solid rgba(255, 255, 255, 0.25); }
.card-corner-br { bottom: 8px; right: 8px; border-bottom: 2px solid rgba(255, 255, 255, 0.25); border-right: 2px solid rgba(255, 255, 255, 0.25); }
.card-cyan:hover .card-corner-tl, .card-cyan:hover .card-corner-br { border-color: #38bdf8; }
.card-purple:hover .card-corner-tl, .card-purple:hover .card-corner-br { border-color: #c084fc; }
.card-emerald:hover .card-corner-tl, .card-emerald:hover .card-corner-br { border-color: #34d399; }

.card-top-row { display: flex; justify-content: space-between; align-items: center; }
.module-code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 700; color: #64748b; letter-spacing: 1px; }

.module-status { font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 999px; letter-spacing: 0.5px; }
.status-live { background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.4); }
.status-ready { background: rgba(16, 185, 129, 0.12); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35); }

.card-icon-hero { width: 50px; height: 50px; border-radius: 14px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1); display: flex; align-items: center; justify-content: center; font-size: 26px; }
.card-title { margin: 0 0 6px 0; font-size: 18px; font-weight: 800; color: #f8fafc; letter-spacing: 0.4px; }
.card-desc { margin: 0; font-size: 13px; line-height: 1.55; color: #94a3b8; }

.card-metrics-strip { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.metric-pill { background: rgba(0, 0, 0, 0.35); border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 8px; padding: 7px 10px; display: flex; flex-direction: column; gap: 2px; }
.m-label { font-size: 10px; color: #64748b; font-weight: 600; }
.m-val { font-size: 13px; font-weight: 800; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #e2e8f0; }

.card-footer { display: flex; justify-content: space-between; align-items: center; padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, 0.08); font-size: 13px; font-weight: 700; color: #cbd5e1; }
.card-cyan:hover .card-footer { color: #38bdf8; }
.card-purple:hover .card-footer { color: #c084fc; }
.card-emerald:hover .card-footer { color: #34d399; }
.enter-arrow { transition: transform 0.2s ease; }
.cyber-card:hover .enter-arrow { transform: translateX(4px); }

.portal-footer { display: flex; justify-content: center; align-items: center; gap: 10px; font-size: 11px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #64748b; padding-top: 2px; }

@keyframes pulse-blink {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.85); }
}

@media screen and (max-width: 960px) {
  .lobby-kpi-grid,
  .data-status-layout,
  .modules-grid {
    grid-template-columns: 1fr;
  }
  .tables-header-row { display: none; }
  .table-status-row { grid-template-columns: 1fr auto; gap: 4px; }
  .tbl-time-cell { font-size: 11px; }
  .portal-cyber-wrapper { align-items: flex-start; }
  .system-title { font-size: 17px; }
  .kpi-number { font-size: 26px; }
}
</style>
<template>
  <div class="portal-cyber-wrapper">
    <div class="cyber-grid-bg"></div>
    <div class="ambient-glow glow-cyan"></div>
    <div class="ambient-glow glow-emerald"></div>

    <div class="portal-container">
      <!-- 1. 頂部行控列 -->
      <header class="portal-topbar">
        <div class="brand-cluster">
          <div class="brand-logo-box">
            <span class="pulse-core"></span>
            <span class="brand-code">TYM</span>
          </div>
          <div class="brand-text">
            <h1 class="system-title">桃園捷運票務大廳</h1>
            <div class="line-pills desktop-only-inline">
              <span class="line-pill purple"><i class="dot"></i>A1–A22</span>
              <span class="line-pill emerald"><i class="dot"></i>G01–G15b</span>
            </div>
          </div>
        </div>

        <div class="telemetry-cluster">
          <div class="telemetry-chip clock-chip">
            <span class="chip-val mono-font">{{ currentTimeStr }}</span>
          </div>
          <div class="telemetry-chip auth-chip">
            <span class="status-dot online"></span>
            <span class="chip-val">{{ operatorName || '已授權同仁' }}</span>
          </div>
          <button type="button" class="btn-cyber-logout" @click="$emit('logout')" title="鎖定系統">
            🔒 鎖定
          </button>
        </div>
      </header>

      <!-- 2. 全線運量：視覺化對比條 + 3 顆核心數字 -->
      <section class="portal-live-telemetry">
        <div class="telemetry-section-header">
          <div class="ts-left">
            <span class="ts-icon">📊</span>
            <h2 class="ts-title">全線即時運量</h2>
            <span v-if="!isInitialSyncing && flowData?.currentOperDateStr" class="ts-date-tag mono-font">
              {{ flowData.currentOperDateStr }} · {{ flowData.dataEndTime || '--' }}
            </span>
            <span v-else-if="isInitialSyncing" class="ts-date-tag syncing-tag">同步中...</span>
          </div>

          <div class="ts-right">
            <span class="sync-badge" :class="`badge-${isInitialSyncing ? 'syncing' : syncStatus}`">
              <span class="sync-dot"></span>
              {{ (isInitialSyncing || syncStatus === 'syncing') ? '同步中' : (syncStatus === 'error' ? '異常' : '5m 自動') }}
            </span>
            <button
              type="button"
              class="btn-mini-refresh"
              :disabled="syncStatus === 'syncing'"
              @click="refreshAllLobbyTelemetry(true)"
            >
              <span :class="{ 'spin-icon': syncStatus === 'syncing' }">🔄</span>
              更新
            </button>
          </div>
        </div>

        <div class="lobby-kpi-grid">
          <div class="lobby-kpi-box kpi-in">
            <div class="kpi-head">
              <span class="kpi-label">進站</span>
              <span v-if="!isInitialSyncing && rateInValue !== null" class="delta-pill" :class="rateInValue >= 0 ? 'up' : 'down'">
                {{ rateInValue >= 0 ? '▲' : '▼' }} {{ Math.abs(rateInValue) }}%
              </span>
            </div>
            <div class="kpi-number text-cyan" :class="{ 'is-syncing-text': isInitialSyncing }">
              {{ isInitialSyncing ? '同步中' : formattedTodayIn }}
            </div>
            <div class="mini-bar-track">
              <div class="mini-bar-fill cyan" :style="{ width: `${inRatioPercent}%` }"></div>
            </div>
          </div>

          <div class="lobby-kpi-box kpi-out">
            <div class="kpi-head">
              <span class="kpi-label">出站</span>
              <span v-if="!isInitialSyncing && rateOutValue !== null" class="delta-pill" :class="rateOutValue >= 0 ? 'up' : 'down'">
                {{ rateOutValue >= 0 ? '▲' : '▼' }} {{ Math.abs(rateOutValue) }}%
              </span>
            </div>
            <div class="kpi-number text-purple-bright" :class="{ 'is-syncing-text': isInitialSyncing }">
              {{ isInitialSyncing ? '同步中' : formattedTodayOut }}
            </div>
            <div class="mini-bar-track">
              <div class="mini-bar-fill purple" :style="{ width: `${outRatioPercent}%` }"></div>
            </div>
          </div>

          <div class="lobby-kpi-box kpi-total">
            <div class="kpi-head">
              <span class="kpi-label">總服務</span>
              <span class="ratio-text mono-font">{{ inRatioPercent }}% / {{ outRatioPercent }}%</span>
            </div>
            <div class="kpi-number text-emerald-bright" :class="{ 'is-syncing-text': isInitialSyncing }">
              {{ isInitialSyncing ? '同步中' : formattedTotalVolume }}
            </div>
            <div class="stacked-ratio-bar" title="進站 vs 出站佔比">
              <span class="seg-in" :style="{ width: `${inRatioPercent}%` }"></span>
              <span class="seg-out" :style="{ width: `${outRatioPercent}%` }"></span>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. 資料與服務健康：精簡行控卡槽 -->
      <section class="portal-data-status-panel">
        <div class="telemetry-section-header">
          <div class="ts-left">
            <span class="ts-icon">🛰️</span>
            <h2 class="ts-title">服務與資料</h2>
            <span v-if="isTelemetrySyncing" class="ts-date-tag syncing-tag">偵測中...</span>
          </div>

          <div class="ts-right">
            <span v-if="restartFeedback" class="restart-toast">{{ restartFeedback }}</span>
            <button
              type="button"
              class="btn-mini-refresh"
              :disabled="isHealthLoading || syncStatus === 'syncing'"
              @click="refreshHealthAndDbStatus(true)"
            >
              <span :class="{ 'spin-icon': isHealthLoading }">🔄</span>
              更新
            </button>
          </div>
        </div>

        <div class="telemetry-console-grid">
          <!-- 左側：3 顆緊湊服務膠囊 -->
          <div class="service-pill-stack">
            <div class="svc-pill" :class="isInitialSyncing ? 's-syncing' : `s-${systemHealth.dataStatus.status}`">
              <span class="svc-dot"></span>
              <span class="svc-name">資料</span>
              <span class="svc-state">{{ isInitialSyncing ? '同步中' : systemHealth.dataStatus.statusText }}</span>
            </div>

            <div class="svc-pill" :class="isInitialSyncing ? 's-syncing' : `s-${systemHealth.nodeRed.status}`">
              <span class="svc-dot"></span>
              <span class="svc-name">Node-RED</span>
              <span class="svc-state">{{ isInitialSyncing ? '同步中' : systemHealth.nodeRed.statusText }}</span>
              <button
                type="button"
                class="svc-restart-btn"
                :disabled="isRestartingNodeRed || isInitialSyncing"
                @click.stop="handleRestartNodeRed"
                title="重啟 Node-RED"
              >
                <span :class="{ 'spin-icon': isRestartingNodeRed }">⚡</span>
                {{ isRestartingNodeRed ? '送出中' : '重啟' }}
              </button>
            </div>

            <div class="svc-pill" :class="isInitialSyncing ? 's-syncing' : `s-${systemHealth.mssql.status}`">
              <span class="svc-dot"></span>
              <span class="svc-name">MSSQL</span>
              <span class="svc-state">{{ isInitialSyncing ? '同步中' : systemHealth.mssql.statusText }}</span>
            </div>
          </div>

          <!-- 右側：資料表刻度新鮮度卡 -->
          <div class="table-pulse-stack">
            <div
              v-for="tbl in evaluatedTables"
              :key="tbl.tableName"
              class="pulse-row"
              :class="isInitialSyncing ? 'p-syncing' : `p-${tbl.uiStatus}`"
            >
              <div class="pulse-row-top">
                <div class="pulse-title-group">
                  <span class="pulse-dot-sm"></span>
                  <strong class="pulse-name">{{ tbl.tableName }}</strong>
                  <span class="pulse-sub desktop-only-inline">
                    {{ tbl.tableName === 'Flow_Summary' ? '15分運量' : '起訖旅次' }}
                  </span>
                </div>
                <div class="pulse-meta mono-font">
                  <span class="pulse-age">{{ isInitialSyncing ? '同步中' : formatRelativeAge_(tbl.updatedAt) }}</span>
                  <span class="pulse-clock">{{ isInitialSyncing ? '--:--' : tbl.updatedAt }}</span>
                </div>
              </div>

              <!-- 3 段式閾值刻度條（綠 0-30m / 黃 30-60m / 紅 60m+） -->
              <div class="segmented-gauge" title="正常 (<=30m) / 延遲 (30-60m) / 中斷 (>60m)">
                <span class="seg seg-ok" :class="{ active: !isInitialSyncing && tbl.uiStatus === 'ok' }"></span>
                <span class="seg seg-delay" :class="{ active: !isInitialSyncing && tbl.uiStatus === 'delay' }"></span>
                <span class="seg seg-err" :class="{ active: !isInitialSyncing && tbl.uiStatus === 'error' }"></span>
                <span v-if="isInitialSyncing" class="seg-sweep"></span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 4. 核心功能模組：圖示化入口 -->
      <main class="modules-grid">
        <article class="cyber-card card-cyan" @click="navigateTo('map')">
          <div class="card-top-row">
            <span class="module-code">01</span>
            <span class="module-status status-live">● LIVE</span>
          </div>
          <div class="card-visual-row">
            <div class="card-icon-hero">🚇</div>
            <div class="card-headline">
              <h2 class="card-title">即時運量戰情</h2>
              <span class="card-stat mono-font">23 站 · 5m</span>
            </div>
          </div>
          <div class="card-footer">
            <span>進入地圖</span>
            <span class="enter-arrow">→</span>
          </div>
        </article>

        <article class="cyber-card card-purple" @click="navigateTo('overtime')">
          <div class="card-top-row">
            <span class="module-code">02</span>
            <span class="module-status status-normal">● 正常</span>
          </div>
          <div class="card-visual-row">
            <div class="card-icon-hero">⏱️</div>
            <div class="card-headline">
              <h2 class="card-title">加班資料</h2>
              <span class="card-stat mono-font">{{ isInitialSyncing ? '同步中' : overtimeLatestDate }}</span>
            </div>
          </div>
          <div class="card-footer">
            <span>開啟報表</span>
            <span class="enter-arrow">→</span>
          </div>
        </article>

          <article class="cyber-card card-emerald" @click="navigateTo('worklog')">
          <div class="card-top-row">
            <span class="module-code">03</span>
            <span class="module-status status-ready">● 正常</span>
          </div>
          <div class="card-visual-row">
            <div class="card-icon-hero">📋</div>
            <div class="card-headline">
              <h2 class="card-title">工作日誌</h2>
              <span class="card-stat mono-font">快速填報</span>
            </div>
          </div>
          <div class="card-footer">
            <span>前往日誌</span>
            <span class="enter-arrow">→</span>
          </div>
        </article>
      </main>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { fetchPassengerFlow } from '../services.js';
import { fetchPeopleWhereData } from '../services/odService.js';
import { fetchOvertimeDashboard } from '../services/overtimeService.js';
import { fetchDbLatestTime } from '../services/dbStatusService.js';

const props = defineProps({ operatorName: { type: String, default: '' } });
const emit = defineEmits(['select-module', 'logout']);

const GAS_SYSTEM_API_URL = "https://script.google.com/macros/s/AKfycbzyvo8pE59kneyvd6DzO79QhFBhNAn6n9rD6ybQ90zJqAucESClHDfwzgYc8uShqnc/exec";
const AUTO_SYNC_INTERVAL_MS = 5 * 60 * 1000;

const currentTimeStr = ref('');
const nowTickMs = ref(Date.now());
let clockTimer = null;
let flowSyncTimer = null;

const isInitialSyncing = ref(true);
const syncStatus = ref('syncing');
const flowData = ref({ totals: { sumTodayIn: 0, sumTodayOut: 0, rateIn: '', rateOut: '' }, currentOperDateStr: '', dataEndTime: '' });
const overtimeLatestDate = ref('--');
const isHealthLoading = ref(false);
const isRestartingNodeRed = ref(false);
const restartFeedback = ref('');

const isTelemetrySyncing = computed(() => isInitialSyncing.value || syncStatus.value === 'syncing' || isHealthLoading.value);
const dbRawTimes = ref({ latestTimestamp: '', afc3Time: '', nodeRedTime: '', mssqlTime: '' });

const systemHealth = ref({
  latestDataTimestamp: '--',
  dataStatus: { status: 'online', statusText: '正常', detail: '--' },
  nodeRed: { status: 'online', statusText: '正常', lastHeartbeat: '--' },
  mssql: { status: 'online', statusText: '正常', latency: '--' },
  tables: [
    { tableName: 'Flow_Summary', label: '15分鐘即時運量彙總表', updatedAt: '--' },
    { tableName: 'OD_Matrix', label: '起訖站旅次分佈資料表', updatedAt: '--' }
  ]
});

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
  return dateMatch ? `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[3].padStart(2, '0')}` : '';
}

function parseTimeMs_(timeStr) {
  const s = String(timeStr || '').trim();
  if (!s || s === '--' || s.includes('undef')) return NaN;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s) ? `${s}:00`.replace(' ', 'T') : s.replace(' ', 'T');
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? NaN : ms;
}

function evaluateFreshness_(timeStr, baseMs = nowTickMs.value) {
  const targetMs = parseTimeMs_(timeStr);
  if (Number.isNaN(targetMs)) return { status: 'online', text: '正常', tableStatus: 'ok' };
  const diffMin = (baseMs - targetMs) / 60000;
  if (diffMin > 60) return { status: 'offline', text: '中斷', tableStatus: 'error' };
  if (diffMin > 30) return { status: 'warn', text: '延遲', tableStatus: 'delay' };
  return { status: 'online', text: '正常', tableStatus: 'ok' };
}

function formatRelativeAge_(timeStr) {
  const ms = parseTimeMs_(timeStr);
  if (Number.isNaN(ms)) return '--';
  const diffMin = Math.max(0, Math.floor((nowTickMs.value - ms) / 60000));
  if (diffMin < 1) return '剛剛';
  if (diffMin < 60) return `${diffMin}m 前`;
  return `${Math.floor(diffMin / 60)}h 前`;
}

function formatDateOnly_(rawVal, fallbackMonth = '') {
  const s = String(rawVal ?? '').trim();
  const full = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (full) return `${full[1]}-${full[2].padStart(2, '0')}-${full[3].padStart(2, '0')}`;
  const m = String(fallbackMonth ?? '').match(/(\d{4})[-/](\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-01` : '';
}

function setTableTime_(tableName, timeStr, fallbackDate = '') {
  const formatted = formatDataTableTime_(timeStr, fallbackDate);
  if (!formatted) return;
  const target = systemHealth.value.tables.find(t => t.tableName === tableName);
  if (target) target.updatedAt = formatted;
}

const evaluatedTables = computed(() =>
  systemHealth.value.tables.map(tbl => {
    const ev = evaluateFreshness_(tbl.updatedAt);
    return { ...tbl, uiStatus: ev.tableStatus };
  })
);

const latestTableTimestamp = computed(() => {
  const list = [...systemHealth.value.tables.map(t => t.updatedAt), dbRawTimes.value.latestTimestamp].filter(t => t && t !== '--');
  if (!list.length) return '--';
  return list.slice().sort((a, b) => (parseTimeMs_(b) || 0) - (parseTimeMs_(a) || 0))[0];
});

const syncLeftLampsFromTimes_ = () => {
  const dEv = evaluateFreshness_(dbRawTimes.value.afc3Time || latestTableTimestamp.value);
  systemHealth.value.dataStatus = { status: dEv.status, statusText: dEv.text, detail: '--' };
  if (systemHealth.value.nodeRed.status !== 'warn' || !isRestartingNodeRed.value) {
    const nEv = evaluateFreshness_(dbRawTimes.value.nodeRedTime || latestTableTimestamp.value);
    systemHealth.value.nodeRed = { status: nEv.status, statusText: nEv.text, lastHeartbeat: '--' };
  }
  const mEv = evaluateFreshness_(dbRawTimes.value.mssqlTime || latestTableTimestamp.value);
  systemHealth.value.mssql = { status: mEv.status, statusText: mEv.text, latency: '--' };
};

const todayInNum = computed(() => Number(flowData.value?.totals?.sumTodayIn) || 0);
const todayOutNum = computed(() => Number(flowData.value?.totals?.sumTodayOut) || 0);
const totalNum = computed(() => todayInNum.value + todayOutNum.value);
const inRatioPercent = computed(() => (totalNum.value > 0 ? Math.round((todayInNum.value / totalNum.value) * 100) : 50));
const outRatioPercent = computed(() => 100 - inRatioPercent.value);

const formattedTodayIn = computed(() => (todayInNum.value > 0 ? todayInNum.value.toLocaleString() : '--'));
const formattedTodayOut = computed(() => (todayOutNum.value > 0 ? todayOutNum.value.toLocaleString() : '--'));
const formattedTotalVolume = computed(() => (totalNum.value > 0 ? totalNum.value.toLocaleString() : '--'));

const rateInValue = computed(() => {
  const raw = flowData.value?.totals?.rateIn;
  return raw === '' || raw === null || raw === undefined || Number.isNaN(Number(raw)) ? null : Number(raw);
});
const rateOutValue = computed(() => {
  const raw = flowData.value?.totals?.rateOut;
  return raw === '' || raw === null || raw === undefined || Number.isNaN(Number(raw)) ? null : Number(raw);
});

function applyOvertimeLatestDate_(data) {
  if (!data) return;
  const activeMonth = data.selectedMonth || (Array.isArray(data.availableMonths) ? data.availableMonths[0] : '');
  const formatted = formatDateOnly_(data.latestDataTimestamp, activeMonth) || formatDateOnly_(data.recentRecords?.[0]?.date, activeMonth) || formatDateOnly_(activeMonth);
  if (formatted) overtimeLatestDate.value = formatted;
}

async function loadOvertimeLatestDate(forceRefresh = false) {
  try {
    const data = await fetchOvertimeDashboard({
      department: 'ALL', projectType: 'ALL', viewerRole: 'ADMIN', forceRefresh,
      onCacheHit: (c) => { if (!isInitialSyncing.value) applyOvertimeLatestDate_(c); }
    });
    applyOvertimeLatestDate_(data);
  } catch (e) {}
}

function applyDbStatusPayload_(dbData) {
  if (!dbData) return;
  const byKey = dbData.byKey || {};
  dbRawTimes.value = {
    latestTimestamp: formatDataTableTime_(dbData.latestTimestamp),
    afc3Time: formatDataTableTime_(byKey.afc3?.updatedAt),
    nodeRedTime: formatDataTableTime_(byKey.nodeRed?.updatedAt),
    mssqlTime: formatDataTableTime_(byKey.mssql?.updatedAt)
  };
  if (dbData.flowSummary?.updatedAt && dbData.flowSummary.updatedAt !== '--') setTableTime_('Flow_Summary', dbData.flowSummary.updatedAt);
  if (dbData.odMatrix?.updatedAt && dbData.odMatrix.updatedAt !== '--') setTableTime_('OD_Matrix', dbData.odMatrix.updatedAt);
  syncLeftLampsFromTimes_();
}

async function loadDbLatestStatus(forceRefresh = false) {
  try {
    const data = await fetchDbLatestTime((c) => { if (!isInitialSyncing.value) applyDbStatusPayload_(c); }, forceRefresh);
    applyDbStatusPayload_(data);
  } catch (e) {}
}

async function loadLobbyFlow() {
  syncStatus.value = 'syncing';
  try {
    const res = await fetchPassengerFlow((cached) => {
      if (!isInitialSyncing.value && cached?.totals) flowData.value = cached;
    });
    if (res?.totals) {
      flowData.value = res;
      syncStatus.value = 'success';
      const flowTbl = systemHealth.value.tables.find(t => t.tableName === 'Flow_Summary');
      if (!flowTbl || flowTbl.updatedAt === '--') {
        setTableTime_('Flow_Summary', formatDataTableTime_(res.dataEndTime, res.currentOperDateStr) || formatDataTableTime_(res.fetchedAt));
      }
    } else {
      syncStatus.value = 'error';
    }
    syncLeftLampsFromTimes_();
  } catch (e) {
    syncStatus.value = 'error';
  }
}

async function fetchSystemHealthStatus(forceOdQuery = false) {
  isHealthLoading.value = true;
  try {
    const url = new URL(GAS_SYSTEM_API_URL);
    url.searchParams.append('action', 'getSystemStatus');
    url.searchParams.append('_t', Date.now().toString());
    const json = await (await fetch(url.toString(), { method: 'GET', cache: 'no-store' })).json();
    if (json.status === 'success' && Array.isArray(json.data?.tables)) {
      json.data.tables.forEach(incoming => {
        if (incoming?.tableName === 'Hourly_Flow') return;
        const existing = systemHealth.value.tables.find(t => t.tableName === incoming.tableName);
        const cleaned = formatDataTableTime_(incoming?.updatedAt);
        if (existing && (!existing.updatedAt || existing.updatedAt === '--') && cleaned) setTableTime_(incoming.tableName, cleaned);
      });
    }
    const odTable = systemHealth.value.tables.find(t => t.tableName === 'OD_Matrix');
    if (forceOdQuery && (!odTable || odTable.updatedAt === '--')) {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const endHour = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:00`;
      const prev = new Date(now.getTime() - 3600000);
      const startHour = `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-${pad(prev.getDate())} ${pad(prev.getHours())}:00`;
      const odRes = await fetchPeopleWhereData({ startTime: startHour, endTime: endHour, station: 'all' });
      setTableTime_('OD_Matrix', formatDataTableTime_(odRes?.latestOdTime) || formatDataTableTime_(odRes?.fetchedAt));
    }
    syncLeftLampsFromTimes_();
  } catch (e) {} finally {
    isHealthLoading.value = false;
  }
}

async function refreshHealthAndDbStatus(forceRefresh = false) {
  nowTickMs.value = Date.now();
  await Promise.all([loadDbLatestStatus(forceRefresh), fetchSystemHealthStatus(forceRefresh)]);
}

async function refreshAllLobbyTelemetry(forceRefresh = false) {
  nowTickMs.value = Date.now();
  if (forceRefresh || todayInNum.value === 0) isInitialSyncing.value = true;
  try {
    await Promise.all([loadDbLatestStatus(forceRefresh), loadLobbyFlow(), fetchSystemHealthStatus(false), loadOvertimeLatestDate(forceRefresh)]);
  } finally {
    isInitialSyncing.value = false;
  }
}

async function handleRestartNodeRed() {
  if (!window.confirm('確定要發送指令重啟 Node-RED 數據排程服務嗎？')) return;
  isRestartingNodeRed.value = true;
  restartFeedback.value = '';
  try {
    const url = new URL(GAS_SYSTEM_API_URL);
    url.searchParams.append('action', 'restartNodeRed');
    url.searchParams.append('operator', props.operatorName || '操作員');
    url.searchParams.append('_t', Date.now().toString());
    const json = await (await fetch(url.toString(), { method: 'GET', cache: 'no-store' })).json();
    if (json.status === 'success') {
      restartFeedback.value = '✅ 已送出重啟';
      systemHealth.value.nodeRed = { status: 'warn', statusText: '重啟中', lastHeartbeat: '--' };
    } else {
      restartFeedback.value = '⚠️ 送出失敗';
    }
  } catch (e) {
    restartFeedback.value = '❌ 連線失敗';
  } finally {
    isRestartingNodeRed.value = false;
    setTimeout(() => { restartFeedback.value = ''; syncLeftLampsFromTimes_(); }, 5000);
  }
}

function updateClock() {
  const now = new Date();
  nowTickMs.value = now.getTime();
  const pad = (n) => String(n).padStart(2, '0');
  currentTimeStr.value = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function navigateTo(moduleKey) { emit('select-module', moduleKey); }

onMounted(() => {
  updateClock();
  clockTimer = setInterval(updateClock, 1000);
  refreshAllLobbyTelemetry(true);
  flowSyncTimer = setInterval(() => refreshAllLobbyTelemetry(true), AUTO_SYNC_INTERVAL_MS);
});

onUnmounted(() => {
  if (clockTimer) clearInterval(clockTimer);
  if (flowSyncTimer) clearInterval(flowSyncTimer);
});
</script>

<style scoped>
.portal-cyber-wrapper { position: relative; min-height: 100vh; width: 100%; background: #070d19; color: #f8fafc; overflow-x: hidden; display: flex; justify-content: center; align-items: center; padding: 20px 16px; box-sizing: border-box; }
.cyber-grid-bg { position: fixed; inset: 0; background-image: linear-gradient(to right, rgba(56,189,248,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.06) 1px, transparent 1px); background-size: 36px 36px; pointer-events: none; z-index: 0; }
.ambient-glow { position: fixed; border-radius: 50%; filter: blur(110px); opacity: 0.25; pointer-events: none; z-index: 0; }
.glow-cyan { width: 420px; height: 420px; background: #0284c7; top: -100px; left: -80px; }
.glow-emerald { width: 380px; height: 380px; background: #059669; bottom: -100px; right: -60px; }

.portal-container { position: relative; z-index: 1; width: 100%; max-width: 1140px; display: flex; flex-direction: column; gap: 14px; }
.portal-topbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; background: rgba(15,23,42,0.88); border: 1px solid rgba(56,189,248,0.25); border-radius: 14px; padding: 12px 18px; }
.brand-cluster { display: flex; align-items: center; gap: 12px; }
.brand-logo-box { position: relative; width: 42px; height: 42px; border-radius: 10px; background: linear-gradient(135deg, rgba(14,165,233,0.25), rgba(16,185,129,0.25)); border: 1px solid rgba(56,189,248,0.55); display: flex; align-items: center; justify-content: center; }
.brand-code { font-family: ui-monospace, monospace; font-weight: 900; font-size: 14px; color: #38bdf8; }
.pulse-core { position: absolute; top: 5px; right: 5px; width: 6px; height: 6px; border-radius: 50%; background: #10b981; animation: pulse-blink 2s infinite; }
.system-title { margin: 0; font-size: 18px; font-weight: 800; }
.line-pills { display: flex; gap: 6px; margin-top: 4px; }
.line-pill { display: inline-flex; align-items: center; gap: 5px; font-size: 10.5px; font-family: ui-monospace, monospace; padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,0.05); }
.line-pill .dot { width: 6px; height: 6px; border-radius: 50%; }
.line-pill.purple .dot { background: #c084fc; }
.line-pill.emerald .dot { background: #34d399; }

.telemetry-cluster { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.telemetry-chip { display: flex; align-items: center; gap: 6px; background: rgba(7,13,25,0.75); border: 1px solid rgba(148,163,184,0.2); padding: 6px 11px; border-radius: 8px; font-size: 12px; }
.mono-font { font-family: ui-monospace, monospace; }
.status-dot.online { width: 8px; height: 8px; border-radius: 50%; background: #10b981; }
.btn-cyber-logout { background: rgba(239,68,68,0.14); border: 1px solid rgba(239,68,68,0.4); color: #fca5a5; padding: 6px 11px; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer; }

.portal-live-telemetry, .portal-data-status-panel { background: linear-gradient(145deg, rgba(15,23,42,0.94), rgba(11,19,35,0.98)); border: 1px solid rgba(56,189,248,0.28); border-radius: 16px; padding: 15px 18px; }
.telemetry-section-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.ts-left { display: flex; align-items: center; gap: 8px; }
.ts-title { margin: 0; font-size: 15px; font-weight: 800; }
.ts-date-tag { font-size: 11px; color: #94a3b8; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.08); padding: 2px 8px; border-radius: 6px; }
.syncing-tag { color: #fbbf24; border-color: rgba(245,158,11,0.45); }
.ts-right { display: flex; align-items: center; gap: 8px; }
.restart-toast { font-size: 11px; font-weight: 700; color: #6ee7b7; background: rgba(16,185,129,0.15); padding: 2px 8px; border-radius: 6px; }

.sync-badge { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 8px; }
.badge-success { background: rgba(16,185,129,0.14); color: #34d399; border: 1px solid rgba(16,185,129,0.35); }
.badge-syncing { background: rgba(245,158,11,0.15); color: #fbbf24; border: 1px solid rgba(245,158,11,0.45); }
.badge-error { background: rgba(239,68,68,0.15); color: #f87171; border: 1px solid rgba(239,68,68,0.4); }
.sync-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.btn-mini-refresh { background: rgba(56,189,248,0.14); border: 1px solid rgba(56,189,248,0.4); color: #38bdf8; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
.spin-icon { display: inline-block; animation: spin 1s linear infinite; }

/* KPI 視覺化 */
.lobby-kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.lobby-kpi-box { background: rgba(7,13,25,0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 13px 16px; display: flex; flex-direction: column; gap: 8px; }
.kpi-head { display: flex; justify-content: space-between; align-items: center; }
.kpi-label { font-size: 12px; font-weight: 700; color: #94a3b8; }
.delta-pill { font-size: 10.5px; font-weight: 800; font-family: ui-monospace, monospace; padding: 1px 7px; border-radius: 999px; }
.delta-pill.up { background: rgba(248,113,113,0.16); color: #fca5a5; }
.delta-pill.down { background: rgba(52,211,153,0.16); color: #6ee7b7; }
.kpi-number { font-size: 30px; font-weight: 900; font-family: ui-monospace, monospace; line-height: 1.1; }
.is-syncing-text { font-size: 18px !important; color: #fbbf24 !important; }
.text-cyan { color: #38bdf8; }
.text-purple-bright { color: #c084fc; }
.text-emerald-bright { color: #34d399; }
.ratio-text { font-size: 10.5px; color: #94a3b8; }

.mini-bar-track { height: 5px; border-radius: 999px; background: rgba(255,255,255,0.08); overflow: hidden; }
.mini-bar-fill { height: 100%; border-radius: 999px; transition: width 0.5s ease; }
.mini-bar-fill.cyan { background: linear-gradient(90deg, #0284c7, #38bdf8); }
.mini-bar-fill.purple { background: linear-gradient(90deg, #9333ea, #c084fc); }

.stacked-ratio-bar { display: flex; height: 6px; border-radius: 999px; overflow: hidden; background: rgba(255,255,255,0.08); gap: 2px; }
.seg-in { background: #38bdf8; transition: width 0.5s ease; }
.seg-out { background: #c084fc; transition: width 0.5s ease; }

/* 精簡行控卡槽 */
.telemetry-console-grid { display: grid; grid-template-columns: 310px 1fr; gap: 12px; align-items: stretch; }
.service-pill-stack { display: flex; flex-direction: column; gap: 8px; }
.svc-pill { display: flex; align-items: center; gap: 8px; padding: 9px 12px; border-radius: 10px; background: rgba(7,13,25,0.78); border: 1px solid rgba(148,163,184,0.16); font-size: 12.5px; }
.svc-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.svc-name { font-weight: 800; color: #f1f5f9; margin-right: auto; }
.svc-state { font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 999px; }
.s-online { border-color: rgba(16,185,129,0.35); }
.s-online .svc-dot { background: #10b981; box-shadow: 0 0 8px #10b981; }
.s-online .svc-state { background: rgba(16,185,129,0.15); color: #34d399; }
.s-warn, .s-syncing { border-color: rgba(245,158,11,0.45); }
.s-warn .svc-dot, .s-syncing .svc-dot { background: #fbbf24; box-shadow: 0 0 8px #fbbf24; animation: pulse-blink 1.2s infinite; }
.s-warn .svc-state, .s-syncing .svc-state { background: rgba(245,158,11,0.16); color: #fbbf24; }
.s-offline { border-color: rgba(239,68,68,0.45); }
.s-offline .svc-dot { background: #ef4444; box-shadow: 0 0 8px #ef4444; }
.s-offline .svc-state { background: rgba(239,68,68,0.16); color: #fca5a5; }
.svc-restart-btn { background: rgba(245,158,11,0.14); border: 1px solid rgba(245,158,11,0.45); color: #fbbf24; font-size: 10.5px; font-weight: 800; padding: 2px 7px; border-radius: 6px; cursor: pointer; }
.svc-restart-btn:hover:not(:disabled) { background: #f59e0b; color: #0f172a; }

.table-pulse-stack { display: flex; flex-direction: column; justify-content: center; gap: 10px; background: rgba(7,13,25,0.65); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 12px 14px; }
.pulse-row { display: flex; flex-direction: column; gap: 7px; padding: 8px 10px; border-radius: 9px; background: rgba(15,23,42,0.72); border: 1px solid rgba(255,255,255,0.05); }
.pulse-row-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.pulse-title-group { display: flex; align-items: center; gap: 7px; }
.pulse-dot-sm { width: 7px; height: 7px; border-radius: 50%; background: #10b981; }
.p-delay .pulse-dot-sm, .p-syncing .pulse-dot-sm { background: #fbbf24; }
.p-error .pulse-dot-sm { background: #ef4444; }
.pulse-name { font-size: 12.5px; color: #f8fafc; }
.pulse-sub { font-size: 11px; color: #94a3b8; }
.pulse-meta { display: flex; align-items: center; gap: 8px; font-size: 11px; }
.pulse-age { font-weight: 800; color: #34d399; }
.p-delay .pulse-age, .p-syncing .pulse-age { color: #fbbf24; }
.p-error .pulse-age { color: #f87171; }
.pulse-clock { color: #64748b; }

.segmented-gauge { position: relative; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; height: 6px; overflow: hidden; border-radius: 999px; }
.seg { background: rgba(148, 163, 184, 0.16); border-radius: 999px; opacity: 1; }
.seg-ok.active { background: #10b981; box-shadow: 0 0 8px rgba(16,185,129,0.45); }
.seg-delay.active { background: #f59e0b; box-shadow: 0 0 8px rgba(245,158,11,0.45); }
.seg-err.active { background: #ef4444; box-shadow: 0 0 8px rgba(239,68,68,0.45); }
.seg-sweep { position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgba(251,191,36,0.75), transparent); animation: sweep-bar 1.2s infinite; }

/* 功能卡片 */
.modules-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.cyber-card { position: relative; background: linear-gradient(155deg, rgba(15,23,42,0.94), rgba(9,15,28,0.98)); border: 1px solid rgba(255,255,255,0.12); border-radius: 16px; padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; cursor: pointer; transition: transform 0.2s ease, border-color 0.2s ease; }
.cyber-card:hover { transform: translateY(-4px); }
.card-cyan:hover { border-color: #38bdf8; }
.card-purple:hover { border-color: #c084fc; }
.card-emerald:hover { border-color: #34d399; }
.card-top-row { display: flex; justify-content: space-between; align-items: center; }
.module-code { font-family: ui-monospace, monospace; font-size: 11px; color: #64748b; font-weight: 800; }
.module-status { font-size: 10.5px; font-weight: 800; padding: 2px 8px; border-radius: 999px; }
.status-live { background: rgba(56,189,248,0.15); color: #38bdf8; }
.status-normal { background: rgba(192,132,252,0.15); color: #c084fc; }
.status-ready { background: rgba(52,211,153,0.14); color: #34d399; }
.card-visual-row { display: flex; align-items: center; gap: 12px; }
.card-icon-hero { width: 44px; height: 44px; border-radius: 12px; background: rgba(255,255,255,0.05); display: flex; align-items: center; justify-content: center; font-size: 22px; flex-shrink: 0; }
.card-title { margin: 0; font-size: 16px; font-weight: 800; }
.card-stat { font-size: 11.5px; color: #94a3b8; }
.card-footer { display: flex; justify-content: space-between; align-items: center; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.08); font-size: 12.5px; font-weight: 700; color: #cbd5e1; }

@keyframes pulse-blink { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.85); } }
@keyframes spin { 100% { transform: rotate(360deg); } }
@keyframes sweep-bar { 0% { transform: translateX(-100%); } 100% { transform: translateX(100%); } }

@media screen and (max-width: 960px) {
  .portal-cyber-wrapper { align-items: flex-start; padding: 10px; }
  .desktop-only-inline { display: none; }
  .telemetry-console-grid { grid-template-columns: 1fr; gap: 8px; }
  .service-pill-stack { gap: 6px; }
  .pulse-row { padding: 7px 9px; }
  .lobby-kpi-grid { gap: 7px; }
  .lobby-kpi-box { padding: 9px; }
  .kpi-number { font-size: 18px; }
  .modules-grid { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; gap: 10px; scrollbar-width: none; -ms-overflow-style: none; }
  .modules-grid::-webkit-scrollbar { display: none; }
  .cyber-card { flex: 0 0 76%; max-width: 280px; scroll-snap-align: start; padding: 13px; }
}
</style>
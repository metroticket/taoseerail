<template>
  <div class="ot-cyber-wrapper">
    <!-- 背景科技網格與環境光暈 -->
    <div class="cyber-grid-bg"></div>
    <div class="ambient-glow glow-purple"></div>
    <div class="ambient-glow glow-cyan"></div>

    <div class="ot-container">
      <!-- 1. 頂部導覽與操作列 -->
      <header class="ot-topbar">
        <div class="topbar-left">
          <button
            type="button"
            class="btn-back-portal"
            @click="$emit('back-to-portal')"
          >
            ⊞ 返回大廳
          </button>
          <div class="title-group">
            <h1 class="page-title">⏱️ 加班管理儀表板</h1>
            <p class="page-subtitle">OVERTIME ANALYTICS &amp; ROLE-BASED ACCESS</p>
          </div>
        </div>

        <div class="topbar-right">
          <!-- 權限層級徽章 -->
          <span class="role-badge" :class="`role-${userRole.toLowerCase()}`">
            {{ roleLabel }}
          </span>

          <!-- 連線狀態徽章 -->
          <span class="status-badge" :class="`badge-${dataSourceMode}`">
            <span class="status-dot"></span>
            <template v-if="isLoading">同步資料中...</template>
            <template v-else-if="dataSourceMode === 'live'">即時數據已同步</template>
            <template v-else-if="dataSourceMode === 'cache'">快取預覽 · 同步中</template>
            <template v-else-if="dataSourceMode === 'error'">連線失敗</template>
            <template v-else>等待載入</template>
          </span>

          <select
            v-if="availableMonths.length > 0"
            v-model="selectedMonth"
            class="cyber-select"
            :disabled="isLoading"
          >
            <option
              v-for="m in availableMonths"
              :key="m"
              :value="m"
            >
              {{ formatMonthLabel(m) }}
            </option>
          </select>

          <button
            type="button"
            class="btn-refresh"
            :disabled="isLoading"
            @click="loadOvertimeData(true)"
            title="強制重新從 GAS 撈取最新資料"
          >
            <span :class="{ 'spin-icon': isLoading }">🔄</span>
            {{ isLoading ? '更新中' : '更新' }}
          </button>
        </div>
      </header>

      <!-- 連線異常提示畫面（完全無假資料） -->
      <section v-if="dataSourceMode === 'error' && !hasAnyData" class="error-state-card">
        <div class="error-icon">📡</div>
        <h3>無法取得加班資料</h3>
        <p>{{ errorMessage || '請確認 GAS 網址已正確部署且網路連線正常' }}</p>
        <button type="button" class="btn-retry" @click="loadOvertimeData(true)">
          🔄 重新抓取資料
        </button>
      </section>

      <!-- 主儀表板內容 -->
      <template v-else>
        <!-- 互動篩選狀態列（有任何圖表被點選時顯示） -->
        <section v-if="hasActiveFilters && !showSkeleton" class="active-filter-bar">
          <div class="af-left">
            <span class="af-label">🎯 聯動篩選中：</span>

            <button
              v-if="selectedDeptFilter !== 'ALL' && isAdmin"
              type="button"
              class="filter-chip chip-purple"
              @click="selectedDeptFilter = 'ALL'"
            >
              單位：{{ selectedDeptFilter }} ✕
            </button>

            <button
              v-if="selectedProjectFilter !== 'ALL'"
              type="button"
              class="filter-chip chip-cyan"
              @click="selectedProjectFilter = 'ALL'"
            >
              類別：{{ selectedProjectFilter === 'P' ? '專案 (P)' : '例行 (R)' }} ✕
            </button>

            <button
              v-if="selectedEmpFilter && !isUser"
              type="button"
              class="filter-chip chip-amber"
              @click="selectedEmpFilter = ''"
            >
              人員：{{ selectedEmpName }} ✕
            </button>
          </div>

          <button type="button" class="btn-clear-all" @click="clearAllFilters">
            清除全部篩選
          </button>
        </section>

        <!-- 2. 頂部 3 張關鍵 KPI 指標卡（均分 3 欄） -->
        <section class="kpi-grid">
          <template v-if="showSkeleton">
            <div v-for="n in 3" :key="`sk-kpi-${n}`" class="kpi-card skeleton-card">
              <div class="sk-line sk-w-50"></div>
              <div class="sk-line sk-h-lg sk-w-70"></div>
              <div class="sk-line sk-w-60"></div>
            </div>
          </template>

          <template v-else>
            <div class="kpi-card border-purple">
              <div class="kpi-head">
                <span class="kpi-label">
                  {{ selectedProjectFilter !== 'ALL'
                    ? (selectedProjectFilter === 'P' ? '本月專案 (P) 加班時數' : '本月例行 (R) 加班時數')
                    : (hasActiveFilters ? '篩選區間加班時數' : '本月累計加班時數') }}
                </span>
                <span class="kpi-tag">TOTAL HRS</span>
              </div>
              <div class="kpi-val text-purple">{{ displayStats.totalHours }} <small>hr</small></div>
              <div class="kpi-sub">
                <template v-if="displayStats.momDiff !== null">
                  較上月
                  <span :class="displayStats.momDiff >= 0 ? 'trend-up' : 'trend-down'">
                    {{ displayStats.momDiff >= 0 ? '▲' : '▼' }} {{ Math.abs(displayStats.momDiff) }}%
                  </span>
                </template>
                <template v-else>共 {{ filteredRecords.length }} 筆符合條件明細</template>
              </div>
            </div>

            <div class="kpi-card border-cyan">
              <div class="kpi-head">
                <span class="kpi-label">本月加班人數</span>
                <span class="kpi-tag">HEADCOUNT</span>
              </div>
              <div class="kpi-val text-cyan">
                {{ displayStats.headcount }}
                <small>人</small>
              </div>
              <div class="kpi-sub">
              </div>
            </div>

            <div class="kpi-card border-emerald">
              <div class="kpi-head">
                <span class="kpi-label">平均每人加班時數</span>
                <span class="kpi-tag">AVG / PERSON</span>
              </div>
              <div class="kpi-val text-emerald">
                {{ displayStats.avgHours }}
                <small>hr</small>
              </div>
              <div class="kpi-sub">月度參考上限 46.0 hr</div>
            </div>
          </template>
        </section>

        <!-- 3. 圖表分析區：左趨勢長條圖 + 右各單位佔比 -->
        <section class="charts-grid">
          <!-- 左側：近 6 個月加班時數趨勢 -->
          <div class="panel-card">
            <div class="panel-header">
              <h2 class="panel-title">📈 近 6 個月加班時數趨勢</h2>
              <span class="panel-meta">
                {{ selectedProjectFilter === 'ALL' ? '點擊長條切換月份' : `已篩選 ${selectedProjectFilter === 'P' ? '專案 (P)' : '例行 (R)'} · 點擊切換月份` }}
              </span>
            </div>

            <div v-if="showSkeleton" class="sk-bars-wrap">
              <div v-for="n in 6" :key="`sk-bar-${n}`" class="sk-bar" :style="{ height: `${30 + n * 10}%` }"></div>
            </div>

            <template v-else-if="monthlyTrend.length > 0">
              <div class="bar-chart-area">
                <div
                  v-for="item in monthlyTrend"
                  :key="item.month"
                  class="bar-col clickable"
                  :class="{ 'is-current': isCurrentTrendBar(item) }"
                  @click="handleSelectTrendMonth(item)"
                >
                  <div class="bar-value mono-font">{{ item.hours }}</div>
                  <div class="bar-track">
                    <div
                      class="bar-fill"
                      :style="{ height: `${Math.round((item.hours / maxTrendHours) * 100)}%` }"
                    ></div>
                  </div>
                  <div class="bar-label">{{ item.month }}</div>
                </div>
              </div>

              <!-- 近 6 個月趨勢統計摘要列（固定於卡片底部） -->
              <div class="trend-summary-row">
                <div class="ts-item">
                  <span class="ts-label">6 個月累計</span>
                  <span class="ts-val mono-font text-cyan">{{ trendSummary.total }} <small>hr</small></span>
                </div>
                <div class="ts-item">
                  <span class="ts-label">月平均時數</span>
                  <span class="ts-val mono-font text-purple">{{ trendSummary.avg }} <small>hr</small></span>
                </div>
                <div class="ts-item">
                  <span class="ts-label">最高峰月份</span>
                  <span class="ts-val mono-font text-emerald">
                    {{ trendSummary.peakMonth }} <small>({{ trendSummary.peakHours }} hr)</small>
                  </span>
                </div>
              </div>
            </template>

            <div v-else class="empty-tip">尚無趨勢資料</div>
          </div>

          <!-- 右側：各單位加班時數分佈 + 專案類(P/R) 快速切換 -->
          <div class="panel-card">
            <div class="panel-header">
              <h2 class="panel-title">🏢 各單位加班時數佔比</h2>
            </div>

            <div v-if="showSkeleton" class="dept-list">
              <div v-for="n in 4" :key="`sk-dept-${n}`" class="sk-dept-row">
                <div class="sk-line sk-w-40"></div>
                <div class="sk-line sk-h-sm sk-w-100"></div>
              </div>
            </div>

            <template v-else>
              <div v-if="departmentSummary.length > 0" class="dept-list">
                <div
                  v-for="dept in departmentSummary"
                  :key="dept.name"
                  class="dept-row"
                  :class="{
                    clickable: isAdmin,
                    'is-selected': selectedDeptFilter === dept.name,
                    'is-dimmed': selectedDeptFilter !== 'ALL' && selectedDeptFilter !== dept.name
                  }"
                  @click="isAdmin && toggleDeptFilter(dept.name)"
                >
                  <div class="dept-row-top">
                    <span class="dept-name">{{ dept.name }}</span>
                    <span class="dept-stats mono-font">
                      {{ dept.hours }} hr ({{ dept.percent }}%)
                    </span>
                  </div>
                  <div class="progress-track">
                    <div
                      class="progress-fill"
                      :class="dept.colorClass"
                      :style="{ width: `${dept.percent}%` }"
                    ></div>
                  </div>
                </div>
              </div>
              <div v-else class="empty-tip">尚無單位統計資料</div>

              <!-- 專案類 (P) vs 例行 (R) 整體聯動切換列 -->
              <div class="project-split-bar">
                <span class="ps-label">專案類篩選：</span>
                <button
                  type="button"
                  class="ps-chip"
                  :class="{ active: selectedProjectFilter === 'P' }"
                  @click="toggleProjectFilter('P')"
                >
                  專案 (P) {{ projectStats.pHours }} hr
                </button>
                <button
                  type="button"
                  class="ps-chip chip-r"
                  :class="{ active: selectedProjectFilter === 'R' }"
                  @click="toggleProjectFilter('R')"
                >
                  例行 (R) {{ projectStats.rHours }} hr
                </button>
              </div>
            </template>
          </div>
        </section>

        <!-- 4. 下半部：個人超時預警 + 近期加班明細 -->
        <section class="details-grid">
          <!-- 左側：個人累計時數與預警 -->
          <div class="panel-card">
            <div class="panel-header">
              <h2 class="panel-title">
                ⚠️ {{ isUser ? '個人月度時數預警' : '個人月度時數預警 (Top 5)' }}
              </h2>
              <span class="panel-meta">
                {{ isUser ? '僅顯示本人紀錄' : '依累計時數排序 · 點擊同仁篩選' }}
              </span>
            </div>

            <div v-if="showSkeleton" class="alert-list">
              <div v-for="n in 3" :key="`sk-emp-${n}`" class="sk-emp-row">
                <div class="sk-line sk-w-30"></div>
                <div class="sk-line sk-h-sm sk-w-50"></div>
              </div>
            </div>

            <div v-else class="alert-list">
              <div
                v-for="emp in filteredEmployeeAlerts"
                :key="emp.empId"
                class="alert-row"
                :class="{
                  clickable: !isUser,
                  'is-selected': selectedEmpFilter === emp.empId,
                  'is-dimmed': selectedEmpFilter && selectedEmpFilter !== emp.empId
                }"
                @click="!isUser && toggleEmpFilter(emp)"
              >
                <div class="emp-info">
                  <div class="emp-name">
                    {{ emp.name }}
                    <span class="emp-id mono-font">{{ emp.empId }}</span>
                  </div>
                  <div class="emp-dept">{{ emp.dept }}</div>
                </div>
                <div class="emp-meter">
                  <div class="meter-val mono-font">{{ emp.hours }} / 46 hr</div>
                  <div class="meter-track">
                    <div
                      class="meter-fill"
                      :class="`level-${emp.level}`"
                      :style="{ width: `${Math.min(100, Math.round((emp.hours / 46) * 100))}%` }"
                    ></div>
                  </div>
                </div>
                <span class="status-pill" :class="`pill-${emp.level}`">
                  {{ emp.levelText }}
                </span>
              </div>

              <div v-if="filteredEmployeeAlerts.length === 0" class="empty-tip">
                {{ isUser ? '本月尚無本人加班紀錄' : '此篩選條件下無人員資料' }}
              </div>
            </div>
          </div>

          <!-- 右側：近期加班申報明細表 -->
          <div class="panel-card">
            <div class="panel-header">
              <h2 class="panel-title">📋 {{ isUser ? '我的近期加班明細' : '近期加班申報明細' }}</h2>
              <div class="header-select-group">
                <span class="count-badge mono-font">{{ filteredRecords.length }} 筆</span>
                <select
                  v-if="isAdmin"
                  v-model="selectedDeptFilter"
                  class="cyber-select select-sm"
                >
                  <option value="ALL">全部單位</option>
                  <option v-for="d in departmentOptions" :key="d" :value="d">{{ d }}</option>
                </select>
                <span v-else-if="isSection" class="dept-lock-pill">
                  🔒 {{ operator?.department }}
                </span>
              </div>
            </div>

            <div v-if="showSkeleton" class="sk-table-wrap">
              <div v-for="n in 5" :key="`sk-tr-${n}`" class="sk-line sk-h-md sk-w-100"></div>
            </div>

            <div v-else class="table-wrap">
              <table class="cyber-table">
                <thead>
                  <tr>
                    <th>日期</th>
                    <th>人員</th>
                    <th>單位</th>
                    <th>類別</th>
                    <th>專案</th>
                    <th>時數</th>
                    <th>事項 / 內容</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="rec in filteredRecords" :key="rec.id">
                    <td class="mono-font text-muted">{{ rec.date }}</td>
                    <td class="font-bold">{{ rec.name }}</td>
                    <td>{{ rec.dept }}</td>
                    <td>
                      <span
                        class="status-pill"
                        :class="(rec.type || '').includes('補休') ? 'pill-ok' : 'pill-warn'"
                      >
                        {{ rec.type || '-' }}
                      </span>
                    </td>
                    <td class="mono-font">
                      <span class="proj-tag" :class="rec.projectType === 'P' ? 'tag-p' : 'tag-r'">
                        {{ rec.projectType || '-' }}
                      </span>
                    </td>
                    <td class="mono-font text-purple">{{ rec.hours }} hr</td>
                    <td class="reason-cell" :title="rec.reason">{{ rec.reason }}</td>
                  </tr>
                  <tr v-if="filteredRecords.length === 0">
                    <td colspan="7" class="empty-row">此篩選條件下尚無加班明細紀錄</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { fetchOvertimeDashboard } from '../services/overtimeService.js';

const props = defineProps({
  operator: {
    type: Object,
    default: () => ({})
  }
});

defineEmits(['back-to-portal']);

// ==================== 權限角色判斷 ====================
const userRole = computed(() => String(props.operator?.role || 'USER').trim().toUpperCase());
const userEmpId = computed(() => String(props.operator?.employeeId || '').trim().toUpperCase());
const userName = computed(() => String(props.operator?.name || '').trim());
const userDept = computed(() => String(props.operator?.department || '').trim());

const isAdmin = computed(() => userRole.value === 'ADMIN');
const isSection = computed(() => userRole.value === 'SECTION');
const isUser = computed(() => !isAdmin.value && !isSection.value);

const roleLabel = computed(() => {
  if (isAdmin.value) return '👑 主管權限 · 全部資料';
  if (isSection.value) return `🛡️ 課長權限 · ${userDept.value || '本課'}`;
  return `👤 一般同仁 · 僅個人`;
});

// ==================== 狀態管理（初始完全空白，無假資料） ====================
const selectedMonth = ref('');
const availableMonths = ref([]);

const selectedDeptFilter = ref('ALL');
const selectedProjectFilter = ref('ALL');
const selectedEmpFilter = ref('');
const selectedEmpName = ref('');

const isLoading = ref(false);
const hasAnyData = ref(false);
const dataSourceMode = ref('idle'); // 'idle' | 'cache' | 'live' | 'error'
const errorMessage = ref('');

const baseStats = ref({
  totalHours: 0,
  headcount: 0,
  avgHours: 0,
  momDiff: null,
  approvedCount: 0,
  pendingCount: 0
});
const monthlyTrend = ref([]);
const departmentSummary = ref([]);
const projectTypeSummary = ref([]);
const employeeAlerts = ref([]);
const recentRecords = ref([]);

const showSkeleton = computed(() => isLoading.value && !hasAnyData.value);

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const hasActiveFilters = computed(() => {
  return (
    (isAdmin.value && selectedDeptFilter.value !== 'ALL') ||
    selectedProjectFilter.value !== 'ALL' ||
    (!isUser.value && !!selectedEmpFilter.value)
  );
});

const departmentOptions = computed(() => {
  const names = departmentSummary.value.map(d => d.name);
  return Array.from(new Set(names));
});

const maxTrendHours = computed(() => Math.max(...monthlyTrend.value.map(i => i.hours), 1));

// 判斷資料列是否屬於當前登入的個人（優先比對工號，缺失或不一致時降級比對姓名）
function isSelfRecord(row) {
  const rowEmpId = String(row?.empId || '').trim().toUpperCase();
  const rowName = String(row?.name || '').trim();
  if (userEmpId.value && rowEmpId && rowEmpId === userEmpId.value) return true;
  if (userName.value && rowName && rowName === userName.value) return true;
  return false;
}

// 近 6 個月趨勢統計摘要（總計 / 月均 / 最高月）
const trendSummary = computed(() => {
  if (!monthlyTrend.value.length) {
    return { total: 0, avg: 0, peakMonth: '-', peakHours: 0 };
  }
  const total = round2(monthlyTrend.value.reduce((sum, i) => sum + (Number(i.hours) || 0), 0));
  const avg = round2(total / monthlyTrend.value.length);
  const peak = monthlyTrend.value.reduce((max, i) => (i.hours > max.hours ? i : max), monthlyTrend.value[0]);
  return {
    total,
    avg,
    peakMonth: peak.month,
    peakHours: peak.hours
  };
});

// 前端雙重保險：一般同仁強制只看自己，課長強制只看該課
const scopedRecords = computed(() => {
  return recentRecords.value.filter(rec => {
    if (isUser.value) {
      return isSelfRecord(rec);
    }
    if (isSection.value && userDept.value) {
      return rec.dept === userDept.value;
    }
    return true;
  });
});

// 聯動過濾後的明細列表
const filteredRecords = computed(() => {
  return scopedRecords.value.filter(rec => {
    if (isAdmin.value && selectedDeptFilter.value !== 'ALL' && rec.dept !== selectedDeptFilter.value) return false;
    if (selectedProjectFilter.value !== 'ALL' && rec.projectType !== selectedProjectFilter.value) return false;
    if (!isUser.value && selectedEmpFilter.value && String(rec.empId || '').toUpperCase() !== selectedEmpFilter.value) return false;
    return true;
  });
});

// 聯動過濾後的個人預警清單（一般同仁僅自己，主管/課長取 Top 5）
const filteredEmployeeAlerts = computed(() => {
  return employeeAlerts.value
    .filter(emp => {
      if (isUser.value) {
        return isSelfRecord(emp);
      }
      if (isSection.value && userDept.value) {
        return emp.dept === userDept.value;
      }
      if (isAdmin.value && selectedDeptFilter.value !== 'ALL' && emp.dept !== selectedDeptFilter.value) return false;
      return true;
    })
    .slice()
    .sort((a, b) => (Number(b.hours) || 0) - (Number(a.hours) || 0))
    .slice(0, 5);
});

// 專案 (P) vs 例行 (R) 時數統計：直接讀取後端回傳的整體統計
const projectStats = computed(() => {
  const pItem = projectTypeSummary.value.find(i => i.code === 'P');
  const rItem = projectTypeSummary.value.find(i => i.code === 'R');
  return {
    pHours: pItem ? pItem.hours : 0,
    rHours: rItem ? rItem.hours : 0
  };
});

// 3 張 KPI 卡統計：只做整體篩選（含 P/R）時直接用後端 baseStats，不退回個人明細重算
const displayStats = computed(() => {
  const isOnlyGlobalFilter = isUser.value || !selectedEmpFilter.value;

  if (isOnlyGlobalFilter) {
    return {
      totalHours: baseStats.value.totalHours ?? 0,
      headcount: baseStats.value.headcount ?? 0,
      avgHours: baseStats.value.avgHours ?? 0,
      momDiff: baseStats.value.momDiff ?? 0
    };
  }

  const list = filteredRecords.value;
  const total = round2(list.reduce((sum, r) => sum + (Number(r.hours) || 0), 0));
  const peopleCount = new Set(list.map(r => r.empId || r.name)).size;
  return {
    totalHours: total,
    headcount: peopleCount,
    avgHours: peopleCount > 0 ? Math.round((total / peopleCount) * 10) / 10 : 0,
    momDiff: null
  };
});

// 互動切換函式
function toggleDeptFilter(deptName) {
  if (!isAdmin.value) return;
  selectedDeptFilter.value = selectedDeptFilter.value === deptName ? 'ALL' : deptName;
  selectedEmpFilter.value = '';
  selectedEmpName.value = '';
}

function toggleProjectFilter(code) {
  selectedProjectFilter.value = selectedProjectFilter.value === code ? 'ALL' : code;
}

function toggleEmpFilter(emp) {
  if (isUser.value) return;
  const id = String(emp.empId || '').toUpperCase();
  if (selectedEmpFilter.value === id) {
    selectedEmpFilter.value = '';
    selectedEmpName.value = '';
  } else {
    selectedEmpFilter.value = id;
    selectedEmpName.value = emp.name;
  }
}

function handleSelectTrendMonth(item) {
  if (item.fullMonth && item.fullMonth !== selectedMonth.value) {
    selectedMonth.value = item.fullMonth;
  }
}

function isCurrentTrendBar(item) {
  if (item.fullMonth) return item.fullMonth === selectedMonth.value;
  return selectedMonth.value && item.month === selectedMonth.value.slice(5) + '月';
}

function clearAllFilters() {
  selectedDeptFilter.value = 'ALL';
  selectedProjectFilter.value = 'ALL';
  selectedEmpFilter.value = '';
  selectedEmpName.value = '';
}

function formatMonthLabel(ym) {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-');
  return `${y} 年 ${m} 月`;
}

// 套用 GAS 回傳資料
function applyDashboardPayload(data) {
  if (!data) return;
  if (Array.isArray(data.availableMonths) && data.availableMonths.length > 0) {
    availableMonths.value = data.availableMonths;
    if (!selectedMonth.value || !data.availableMonths.includes(selectedMonth.value)) {
      selectedMonth.value = data.selectedMonth || data.availableMonths[0];
    }
  }
  if (data.stats) baseStats.value = data.stats;
  monthlyTrend.value = Array.isArray(data.monthlyTrend) ? data.monthlyTrend : [];
  departmentSummary.value = Array.isArray(data.departmentSummary) ? data.departmentSummary : [];
  projectTypeSummary.value = Array.isArray(data.projectTypeSummary) ? data.projectTypeSummary : [];
  employeeAlerts.value = Array.isArray(data.employeeAlerts) ? data.employeeAlerts : [];
  recentRecords.value = Array.isArray(data.recentRecords) ? data.recentRecords : [];
  hasAnyData.value = true;
}

async function loadOvertimeData(forceRefresh = false) {
  isLoading.value = true;
  errorMessage.value = '';
  try {
    const data = await fetchOvertimeDashboard({
      month: selectedMonth.value,
      department: isSection.value ? userDept.value : 'ALL',
      projectType: selectedProjectFilter.value,
      viewerEmpId: userEmpId.value,
      viewerDept: userDept.value,
      viewerRole: userRole.value,
      forceRefresh,
      onCacheHit: (cachedData) => {
        applyDashboardPayload(cachedData);
        dataSourceMode.value = 'cache';
      }
    });
    applyDashboardPayload(data);
    dataSourceMode.value = 'live';
  } catch (err) {
    errorMessage.value = err?.message || '無法連線至 GAS 伺服器';
    if (!hasAnyData.value) {
      dataSourceMode.value = 'error';
    }
  } finally {
    isLoading.value = false;
  }
}

// 監聽專案類篩選 (P/R) 變化，重新向後端取得整體數據
watch(selectedProjectFilter, () => {
  loadOvertimeData(false);
});

watch(selectedMonth, (newVal, oldVal) => {
  if (oldVal && newVal !== oldVal) {
    clearAllFilters();
    loadOvertimeData(false);
  }
});

onMounted(() => {
  loadOvertimeData(false);
});
</script>

<style scoped>
/* ==================== 底圖與容器 ==================== */
.ot-cyber-wrapper {
  position: relative;
  min-height: 100vh;
  width: 100%;
  background-color: #070d19;
  color: #f8fafc;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  padding: 22px 16px 36px;
  box-sizing: border-box;
  overflow-x: hidden;
  display: flex;
  justify-content: center;
}

.cyber-grid-bg {
  position: fixed;
  inset: 0;
  background-image:
    linear-gradient(to right, rgba(192, 132, 252, 0.05) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(56, 189, 248, 0.05) 1px, transparent 1px);
  background-size: 36px 36px;
  pointer-events: none;
  z-index: 0;
}

.ambient-glow {
  position: fixed;
  border-radius: 50%;
  filter: blur(120px);
  opacity: 0.22;
  pointer-events: none;
  z-index: 0;
}
.glow-purple { width: 420px; height: 420px; background: #7c3aed; top: -100px; left: -80px; }
.glow-cyan { width: 380px; height: 380px; background: #0284c7; bottom: -100px; right: -60px; }

.ot-container {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 1200px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* ==================== 頂部導覽列 ==================== */
.ot-topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  background: rgba(15, 23, 42, 0.88);
  backdrop-filter: blur(14px);
  border: 1px solid rgba(192, 132, 252, 0.35);
  border-radius: 14px;
  padding: 14px 20px;
}

.topbar-left { display: flex; align-items: center; gap: 14px; }

.btn-back-portal {
  background: rgba(56, 189, 248, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.45);
  color: #38bdf8;
  font-size: 13px;
  font-weight: 800;
  padding: 8px 14px;
  border-radius: 9px;
  cursor: pointer;
  transition: all 0.2s ease;
}
.btn-back-portal:hover { background: #38bdf8; color: #0f172a; }

.page-title { margin: 0; font-size: 19px; font-weight: 800; color: #f8fafc; }
.page-subtitle {
  margin: 2px 0 0;
  font-size: 10.5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: 1.4px;
  color: #c084fc;
}

.topbar-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

/* 權限徽章 */
.role-badge {
  font-size: 11px;
  font-weight: 800;
  padding: 5px 10px;
  border-radius: 6px;
}
.role-admin { color: #fde68a; background: rgba(245, 158, 11, 0.16); border: 1px solid rgba(245, 158, 11, 0.45); }
.role-section { color: #bae6fd; background: rgba(56, 189, 248, 0.16); border: 1px solid rgba(56, 189, 248, 0.45); }
.role-user { color: #e2e8f0; background: rgba(148, 163, 184, 0.16); border: 1px solid rgba(148, 163, 184, 0.4); }

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  padding: 5px 10px;
  border-radius: 6px;
}
.status-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.badge-idle { color: #94a3b8; background: rgba(148, 163, 184, 0.12); border: 1px solid rgba(148, 163, 184, 0.35); }
.badge-cache { color: #fbbf24; background: rgba(245, 158, 11, 0.14); border: 1px solid rgba(245, 158, 11, 0.4); }
.badge-live { color: #34d399; background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(16, 185, 129, 0.4); }
.badge-error { color: #fca5a5; background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.4); }

.cyber-select {
  background: rgba(7, 13, 25, 0.9);
  border: 1px solid rgba(148, 163, 184, 0.35);
  color: #f8fafc;
  font-size: 12.5px;
  font-weight: 700;
  padding: 7px 12px;
  border-radius: 8px;
  outline: none;
  cursor: pointer;
}
.cyber-select:focus { border-color: #c084fc; }
.select-sm { padding: 4px 10px; font-size: 11.5px; }

.dept-lock-pill {
  font-size: 11.5px;
  font-weight: 700;
  color: #7dd3fc;
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.35);
  padding: 3px 9px;
  border-radius: 6px;
}

.btn-refresh {
  background: rgba(192, 132, 252, 0.14);
  border: 1px solid rgba(192, 132, 252, 0.45);
  color: #c084fc;
  font-size: 12px;
  font-weight: 700;
  padding: 7px 12px;
  border-radius: 8px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: all 0.2s ease;
}
.btn-refresh:hover:not(:disabled) { background: #c084fc; color: #0f172a; }
.btn-refresh:disabled { opacity: 0.6; cursor: not-allowed; }
.spin-icon { display: inline-block; animation: spin 1s linear infinite; }
@keyframes spin { 100% { transform: rotate(360deg); } }

/* ==================== 錯誤狀態卡 ==================== */
.error-state-card {
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(239, 68, 68, 0.45);
  border-radius: 16px;
  padding: 48px 24px;
  text-align: center;
}
.error-icon { font-size: 40px; margin-bottom: 10px; }
.error-state-card h3 { margin: 0 0 8px; font-size: 18px; color: #fca5a5; }
.error-state-card p { margin: 0 0 18px; font-size: 13.5px; color: #94a3b8; }
.btn-retry {
  background: rgba(56, 189, 248, 0.16);
  border: 1px solid rgba(56, 189, 248, 0.5);
  color: #38bdf8;
  font-size: 13px;
  font-weight: 700;
  padding: 9px 18px;
  border-radius: 9px;
  cursor: pointer;
}
.btn-retry:hover { background: #38bdf8; color: #0f172a; }

/* ==================== 骨架屏 (Skeleton Shimmer) ==================== */
@keyframes shimmer {
  0% { background-position: -400px 0; }
  100% { background-position: 400px 0; }
}
.sk-line,
.sk-bar {
  border-radius: 6px;
  background: linear-gradient(90deg, rgba(255,255,255,0.04) 25%, rgba(255,255,255,0.12) 50%, rgba(255,255,255,0.04) 75%);
  background-size: 800px 100%;
  animation: shimmer 1.4s infinite linear;
}
.skeleton-card { display: flex; flex-direction: column; gap: 12px; }
.sk-line { height: 12px; }
.sk-h-sm { height: 8px; }
.sk-h-md { height: 28px; }
.sk-h-lg { height: 34px; }
.sk-w-30 { width: 30%; }
.sk-w-40 { width: 40%; }
.sk-w-50 { width: 50%; }
.sk-w-60 { width: 60%; }
.sk-w-70 { width: 70%; }
.sk-w-100 { width: 100%; }

.sk-bars-wrap {
  height: 225px;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 10px 6px;
}
.sk-bar { flex: 1; max-width: 48px; border-radius: 8px 8px 0 0; }
.sk-dept-row { display: flex; flex-direction: column; gap: 6px; }
.sk-emp-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 12px;
  border-radius: 10px;
  background: rgba(7, 13, 25, 0.5);
}
.sk-table-wrap { display: flex; flex-direction: column; gap: 10px; padding: 6px 0; }

/* ==================== 聯動篩選標籤列 ==================== */
.active-filter-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(56, 189, 248, 0.35);
  border-radius: 10px;
  padding: 8px 14px;
}
.af-left { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.af-label { font-size: 12px; font-weight: 700; color: #94a3b8; }

.filter-chip {
  font-size: 11.5px;
  font-weight: 700;
  padding: 3px 10px;
  border-radius: 999px;
  cursor: pointer;
  border: 1px solid transparent;
}
.chip-purple { background: rgba(192, 132, 252, 0.2); border-color: #c084fc; color: #e9d5ff; }
.chip-cyan { background: rgba(56, 189, 248, 0.2); border-color: #38bdf8; color: #bae6fd; }
.chip-amber { background: rgba(251, 191, 36, 0.2); border-color: #fbbf24; color: #fde68a; }

.btn-clear-all {
  background: transparent;
  border: 1px solid rgba(248, 113, 113, 0.5);
  color: #fca5a5;
  font-size: 11.5px;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 6px;
  cursor: pointer;
}
.btn-clear-all:hover { background: rgba(239, 68, 68, 0.2); color: #fff; }

/* ==================== KPI 卡片 (3 欄均分) ==================== */
.kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.kpi-card {
  background: linear-gradient(145deg, rgba(15, 23, 42, 0.92), rgba(9, 15, 28, 0.96));
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 14px;
  padding: 16px 18px;
}
.border-purple { border-top: 3px solid #c084fc; }
.border-cyan { border-top: 3px solid #38bdf8; }
.border-emerald { border-top: 3px solid #34d399; }

.kpi-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.kpi-label { font-size: 12.5px; font-weight: 700; color: #94a3b8; }
.kpi-tag { font-size: 9px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #64748b; }
.kpi-val { font-size: 32px; font-weight: 900; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; line-height: 1.1; }
.kpi-val small { font-size: 14px; font-weight: 600; opacity: 0.8; }

.text-purple { color: #c084fc; }
.text-cyan { color: #38bdf8; }
.text-emerald { color: #34d399; }
.text-muted { color: #94a3b8; }
.font-bold { font-weight: 700; }
.mono-font { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.kpi-sub { margin-top: 8px; font-size: 11.5px; color: #64748b; }
.trend-up { color: #f87171; font-weight: 800; }
.trend-down { color: #34d399; font-weight: 800; }

/* ==================== 圖表區與可點擊狀態 ==================== */
.charts-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 16px; }
.details-grid { display: grid; grid-template-columns: 1fr 1.55fr; gap: 16px; }

.panel-card {
  background: linear-gradient(145deg, rgba(15, 23, 42, 0.92), rgba(11, 19, 35, 0.96));
  border: 1px solid rgba(56, 189, 248, 0.22);
  border-radius: 16px;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel-header { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.panel-title { margin: 0; font-size: 15px; font-weight: 800; color: #f8fafc; }
.panel-meta { font-size: 11px; color: #64748b; }
.header-select-group { display: flex; align-items: center; gap: 8px; }
.count-badge { font-size: 11px; color: #38bdf8; background: rgba(56, 189, 248, 0.14); padding: 3px 8px; border-radius: 6px; }

.clickable { cursor: pointer; transition: all 0.2s ease; }
.is-dimmed { opacity: 0.38; }

/* 左側長條圖：自動填滿卡片高度、不再留白 */
.bar-chart-area {
  flex: 1;
  min-height: 225px;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 8px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}
.bar-col {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}
.bar-col:hover .bar-fill { filter: brightness(1.2); }
.bar-value { font-size: 11px; color: #94a3b8; font-weight: 700; }
.bar-col.is-current .bar-value { color: #c084fc; }
.bar-track {
  width: 100%;
  max-width: 48px;
  height: 175px;
  background: rgba(255, 255, 255, 0.04);
  border-radius: 8px 8px 0 0;
  display: flex;
  align-items: flex-end;
  overflow: hidden;
}
.bar-fill {
  width: 100%;
  background: linear-gradient(180deg, #38bdf8, #0369a1);
  border-radius: 8px 8px 0 0;
  transition: height 0.35s ease;
}
.bar-col.is-current .bar-fill {
  background: linear-gradient(180deg, #c084fc, #7e22ce);
  box-shadow: 0 0 16px rgba(192, 132, 252, 0.45);
}
.bar-label { font-size: 11.5px; color: #94a3b8; padding-bottom: 6px; }

/* 近 6 個月趨勢底部摘要列 */
.trend-summary-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}
.ts-item {
  background: rgba(7, 13, 25, 0.65);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ts-label { font-size: 11px; color: #64748b; font-weight: 700; }
.ts-val { font-size: 16px; font-weight: 800; }
.ts-val small { font-size: 11px; font-weight: 600; opacity: 0.85; }

/* 右側單位清單：限制最大高度＋質感細捲軸 */
.dept-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 290px;
  overflow-y: auto;
  padding-right: 4px;
}
.dept-list::-webkit-scrollbar { width: 5px; }
.dept-list::-webkit-scrollbar-track { background: rgba(255, 255, 255, 0.03); border-radius: 999px; }
.dept-list::-webkit-scrollbar-thumb { background: rgba(56, 189, 248, 0.35); border-radius: 999px; }
.dept-list::-webkit-scrollbar-thumb:hover { background: rgba(56, 189, 248, 0.6); }

.dept-row {
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid transparent;
}
.dept-row.clickable:hover { background: rgba(255, 255, 255, 0.04); }
.dept-row.is-selected {
  background: rgba(192, 132, 252, 0.12);
  border-color: rgba(192, 132, 252, 0.45);
}
.dept-row-top { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 5px; }
.dept-name { font-weight: 700; color: #e2e8f0; }
.dept-stats { font-size: 12px; color: #94a3b8; }
.progress-track { height: 9px; background: rgba(255, 255, 255, 0.06); border-radius: 999px; overflow: hidden; }
.progress-fill { height: 100%; border-radius: 999px; }
.fill-purple { background: linear-gradient(90deg, #9333ea, #c084fc); }
.fill-cyan { background: linear-gradient(90deg, #0284c7, #38bdf8); }
.fill-emerald { background: linear-gradient(90deg, #059669, #34d399); }
.fill-amber { background: linear-gradient(90deg, #d97706, #fbbf24); }

/* 專案 P / 例行 R 切換條 */
.project-split-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}
.ps-label { font-size: 11.5px; color: #64748b; font-weight: 700; }
.ps-chip {
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.35);
  color: #7dd3fc;
  font-size: 11.5px;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 999px;
  cursor: pointer;
}
.ps-chip.chip-r {
  background: rgba(148, 163, 184, 0.12);
  border-color: rgba(148, 163, 184, 0.35);
  color: #cbd5e1;
}
.ps-chip.active { background: #38bdf8; color: #0f172a; }

/* ==================== 個人預警 ==================== */
.alert-list { display: flex; flex-direction: column; gap: 8px; }
.alert-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: rgba(7, 13, 25, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 10px;
  padding: 9px 12px;
}
.alert-row.clickable:hover { border-color: rgba(56, 189, 248, 0.45); }
.alert-row.is-selected {
  background: rgba(251, 191, 36, 0.12);
  border-color: rgba(251, 191, 36, 0.6);
}
.emp-info { min-width: 100px; }
.emp-name { font-size: 13px; font-weight: 800; color: #f8fafc; }
.emp-id { font-size: 10.5px; color: #64748b; margin-left: 4px; }
.emp-dept { font-size: 11px; color: #94a3b8; margin-top: 2px; }
.emp-meter { flex: 1; }
.meter-val { font-size: 10.5px; color: #cbd5e1; margin-bottom: 4px; text-align: right; }
.meter-track { height: 6px; background: rgba(255, 255, 255, 0.08); border-radius: 999px; overflow: hidden; }
.meter-fill { height: 100%; border-radius: 999px; }
.level-danger { background: #ef4444; }
.level-warn { background: #f59e0b; }
.level-ok { background: #10b981; }

.status-pill { font-size: 11px; font-weight: 800; padding: 3px 8px; border-radius: 999px; white-space: nowrap; }
.pill-danger { background: rgba(239, 68, 68, 0.16); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.4); }
.pill-warn { background: rgba(245, 158, 11, 0.16); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4); }
.pill-ok { background: rgba(16, 185, 129, 0.16); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); }

/* ==================== 明細表格 ==================== */
.table-wrap { overflow-x: auto; }
.cyber-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.cyber-table th {
  text-align: left;
  font-size: 11px;
  font-weight: 700;
  color: #64748b;
  padding: 8px 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  white-space: nowrap;
}
.cyber-table td {
  padding: 9px 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  color: #e2e8f0;
  white-space: nowrap;
}
.proj-tag { font-size: 10.5px; font-weight: 800; padding: 2px 6px; border-radius: 4px; }
.tag-p { background: rgba(56, 189, 248, 0.16); color: #38bdf8; }
.tag-r { background: rgba(148, 163, 184, 0.16); color: #cbd5e1; }
.reason-cell { max-width: 240px; overflow: hidden; text-overflow: ellipsis; }
.empty-row, .empty-tip { text-align: center; color: #64748b; padding: 18px 8px !important; font-size: 12.5px; }

/* ==================== RWD 手機與平板 ==================== */
@media screen and (max-width: 1024px) {
  .charts-grid, .details-grid { grid-template-columns: 1fr; }
}
@media screen and (max-width: 768px) {
  .kpi-grid { grid-template-columns: 1fr; }
}
@media screen and (max-width: 600px) {
  .trend-summary-row { grid-template-columns: 1fr; }
  .alert-row { flex-wrap: wrap; }
}
</style>
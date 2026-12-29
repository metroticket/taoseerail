<template>
  <div class="worklog-shell">
    <!-- 頂部列 -->
    <header class="wl-topbar">
      <div class="wl-left">
        <button type="button" class="btn-back" @click="$emit('back-to-portal')">← 返回大廳</button>
        <div>
          <h1 class="wl-title">每日工作日誌管理</h1>
          <div class="wl-sub">
            {{ operatorDisplay }} · 權限：{{ roleLabel }} · 當月工作天：{{ monthWorkdays }} 天
          </div>
        </div>
      </div>

      <div class="wl-actions">
        <button type="button" class="btn-primary btn-create-full" @click="openCreateModal">＋ 新增工作日誌</button>
        <button
          type="button"
          class="btn-export"
          :disabled="checkedLogs.length === 0"
          @click="exportCheckedPdf"
        >
          📄 匯出 PDF ({{ checkedLogs.length }})
        </button>
        <button
          type="button"
          class="btn-ghost"
          :disabled="checkedLogs.length === 0"
          @click="exportCheckedCsv"
        >
          CSV ({{ checkedLogs.length }})
        </button>
      </div>
    </header>

    <div v-if="toastMsg" class="wl-toast">{{ toastMsg }}</div>

    <!-- 篩選列 -->
    <section class="wl-filters">
      <div class="filter-item">
        <label>月份（動態）</label>
        <select v-model="selectedMonth" @change="loadDashboard(false)">
          <option v-if="validAvailableMonths.length === 0" value="">尚無資料</option>
          <option v-for="m in validAvailableMonths" :key="m" :value="m">{{ formatRocMonth(m) }}</option>
        </select>
      </div>

      <div class="filter-item">
        <label>單位</label>
        <select v-model="selectedDept">
          <option value="ALL">全部單位</option>
          <option v-for="d in visibleDepartments" :key="d" :value="d">{{ d }}</option>
        </select>
      </div>

      <div class="filter-item multi-person-box" ref="empDropdownRef">
        <label>姓名（可複選）</label>
        <button
          type="button"
          class="emp-dd-trigger"
          :class="{ open: isEmpDropdownOpen }"
          @click="toggleEmpDropdown"
        >
          <span class="emp-dd-text">{{ selectedEmployeesSummary }}</span>
          <span class="emp-dd-caret">▾</span>
        </button>

        <div v-if="isEmpDropdownOpen" class="emp-dd-menu">
          <div class="emp-dd-toolbar">
            <input
              v-model.trim="empSearch"
              type="text"
              class="emp-dd-search"
              placeholder="搜尋姓名或工號..."
              @click.stop
            />
            <button type="button" class="mini-link" @click="selectAllVisibleEmployees">全選</button>
            <button type="button" class="mini-link" @click="clearSelectedEmployees">清除</button>
          </div>
          <div class="emp-dd-list">
            <label
              v-for="emp in filteredDropdownEmployees"
              :key="emp.empId"
              class="emp-dd-option"
            >
              <input
                type="checkbox"
                :value="emp.empId"
                v-model="selectedEmpIds"
              />
              <span class="emp-dd-name">{{ emp.name }}</span>
              <small class="emp-dd-meta">{{ emp.empId }}<template v-if="isExecutive && emp.dept"> · {{ emp.dept }}</template></small>
            </label>
            <div v-if="filteredDropdownEmployees.length === 0" class="emp-dd-empty">無符合人員</div>
          </div>
        </div>
      </div>

      <div class="filter-item">
        <label>專案類別</label>
        <select v-model="selectedCategory">
          <option value="ALL">全部 (P / R)</option>
          <option value="P">P - 專案</option>
          <option value="R">R - 例行作業</option>
        </select>
      </div>

      <div class="filter-item grow">
        <label>關鍵字</label>
        <input v-model.trim="keyword" type="text" placeholder="搜尋專案名稱、內容、人員..." />
      </div>

      <button type="button" class="btn-refresh" :disabled="isLoading" @click="loadDashboard(true)">
        {{ isLoading ? '同步中...' : '🔄 重新整理' }}
      </button>
    </section>

    <!-- KPI 摘要 -->
    <section class="wl-kpis">
      <div class="kpi-card">
        <span class="kpi-label">累計工時（含例行區間精算）</span>
        <strong class="kpi-val mono cyan">{{ totalHours.toFixed(1) }} hr</strong>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">每月平均工時（÷{{ monthWorkdays }}）</span>
        <strong class="kpi-val mono">{{ monthlyAvgHours.toFixed(1) }} hr</strong>
      </div>
    </section>

    <!-- 例行工作清單（嚴格僅呈現本人，且排除結束日期 < 今日） -->
    <section class="wl-routines" v-if="filteredRoutines.length > 0">
      <div class="routine-head">
        <strong>📌 例行工作清單（{{ filteredRoutines.length }} 項）</strong>
      </div>
      <div class="routine-grid">
        <div v-for="rt in filteredRoutines" :key="rt.id" class="routine-card">
          <div class="rt-top">
            <span class="cat-badge" :class="`cat-${rt.category}`">{{ rt.category }}</span>
            <span class="freq-badge" :class="`freq-${rt.frequency || 'MONTHLY'}`">{{ formatFreqLabel(rt.frequency) }}</span>
            <span class="rt-emp">{{ rt.name }} ({{ rt.empId }})</span>
            <span class="rt-hrs mono">{{ Number(rt.hours || 0).toFixed(1) }} hr/次</span>
          </div>
          <div class="rt-title">{{ rt.projectName }}</div>
          <div class="rt-content">{{ rt.content }}</div>
          <div class="rt-meta mono">
            區間：{{ formatRocDateFromIso(rt.startDate) || rt.startMonth || '未設' }} ~ {{ formatRocDateFromIso(rt.endDate) || rt.endMonth || '持續中' }}
            · 當月預估 {{ calcRoutinePeriodHours(rt).toFixed(1) }} hr
          </div>
          <div class="rt-actions rt-actions-3">
            <button type="button" class="btn-rt-edit" @click="openEditRoutineModal(rt)">修改</button>
            <button type="button" class="btn-rt-end" @click="openEndRoutineModal(rt)">結束</button>
            <button type="button" class="btn-rt-del" @click="openHardDeleteRoutineModal(rt)">刪除</button>
          </div>
        </div>
      </div>
    </section>

    <!-- 日誌列表 -->
    <section class="wl-table-wrap">
      <div v-if="errorMsg" class="wl-error">{{ errorMsg }}</div>
      <div v-else-if="isLoading && logs.length === 0 && virtualRoutines.length === 0 && routines.length === 0" class="wl-empty">正在載入工作日誌...</div>
      <div v-else-if="displayRows.length === 0" class="wl-empty">此月份尚無符合權限的工作日誌紀錄。</div>

      <template v-else>
        <!-- 桌機版表格 -->
        <table class="wl-table desktop-only">
          <thead>
            <tr>
              <th class="check-col">
                <input
                  type="checkbox"
                  :checked="isAllFilteredChecked"
                  @change="toggleCheckAllFiltered"
                  title="全選/取消全選"
                />
              </th>
              <th>日期 / 頻率</th>
              <th>人員</th>
              <th>單位</th>
              <th>類別</th>
              <th>專案/作業名稱</th>
              <th>工作內容</th>
              <th class="num">當月工時</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in pagedRows"
              :key="row.id"
              :class="{ 'row-unchecked': !isRowChecked(row.id), 'row-routine': row.isRoutineVirtual }"
            >
              <td class="check-col">
                <input
                  type="checkbox"
                  :checked="isRowChecked(row.id)"
                  @change="toggleRowCheck(row.id)"
                />
              </td>
              <td class="mono">
                <template v-if="row.isRoutineVirtual">
                  <span class="routine-pill">{{ row.rocDate }}</span>
                </template>
                <template v-else>
                  {{ row.rocDate }}
                </template>
              </td>
              <td>
                {{ row.name }} <span class="muted">({{ row.empId }})</span>
                <span v-if="isLeaveProxyRow(row)" class="proxy-pill proxy-pill-inline">請假代理</span>
              </td>
              <td>{{ row.dept }}</td>
              <td>
                <span class="cat-badge" :class="`cat-${row.category}`">{{ row.category }}</span>
              </td>
              <td class="strong">{{ row.projectName }}</td>
              <td class="content-cell">{{ row.content }}</td>
              <td class="num mono">{{ Number(row.hours || 0).toFixed(1) }}</td>
            </tr>
          </tbody>
        </table>

        <!-- 手機版卡片列表 -->
        <div class="mobile-log-list mobile-only">
          <div class="mobile-select-bar">
            <label class="mobile-check-all">
              <input
                type="checkbox"
                :checked="isAllFilteredChecked"
                @change="toggleCheckAllFiltered"
              />
              <span>全選本頁/篩選結果（已勾選 {{ checkedLogs.length }} 筆）</span>
            </label>
          </div>

          <div
            v-for="row in pagedRows"
            :key="`m-${row.id}`"
            class="mobile-log-card"
            :class="{ 'row-unchecked': !isRowChecked(row.id), 'row-routine': row.isRoutineVirtual }"
          >
            <div class="m-card-top">
              <label class="m-check-wrap">
                <input
                  type="checkbox"
                  :checked="isRowChecked(row.id)"
                  @change="toggleRowCheck(row.id)"
                />
                <span v-if="row.isRoutineVirtual" class="routine-pill">{{ row.rocDate }}</span>
                <span v-else class="mono m-date">{{ row.rocDate }}</span>
              </label>

              <div class="m-badges">
                <span class="cat-badge" :class="`cat-${row.category}`">{{ row.category }}</span>
                <span class="m-hours mono">{{ Number(row.hours || 0).toFixed(1) }} hr</span>
              </div>
            </div>

            <div class="m-card-person">
              <strong>{{ row.name }}</strong>
              <span class="muted">({{ row.empId }})</span>
              <span class="m-dept">{{ row.dept }}</span>
              <span v-if="isLeaveProxyRow(row)" class="proxy-pill proxy-pill-inline">請假代理</span>
            </div>

            <div class="m-card-title">{{ row.projectName }}</div>
            <div class="m-card-content">{{ row.content }}</div>
          </div>
        </div>

        <!-- 分頁列（每頁最多 10 筆） -->
        <div class="wl-pagination">
          <div class="page-info mono">
            顯示第 {{ pageStartIndex + 1 }}–{{ pageEndIndex }} 筆 / 共 {{ displayRows.length }} 筆（第 {{ currentPage }} / {{ totalPages }} 頁）
          </div>

          <div class="page-btns">
            <button
              type="button"
              class="page-btn"
              :disabled="currentPage <= 1"
              @click="goToPage(currentPage - 1)"
            >
              ‹ 上一頁
            </button>

            <template v-for="(item, idx) in paginationItems" :key="`pg-${idx}-${item}`">
              <span v-if="item === '...'" class="page-ellipsis">…</span>
              <button
                v-else
                type="button"
                class="page-btn mono"
                :class="{ active: item === currentPage }"
                @click="goToPage(item)"
              >
                {{ item }}
              </button>
            </template>

            <button
              type="button"
              class="page-btn"
              :disabled="currentPage >= totalPages"
              @click="goToPage(currentPage + 1)"
            >
              下一頁 ›
            </button>

            <button
              type="button"
              class="page-btn"
              :disabled="currentPage >= totalPages"
              @click="goToPage(totalPages)"
            >
              最後一頁 »
            </button>
          </div>
        </div>
      </template>
    </section>

    <!-- 新增工作日誌 Modal -->
    <div v-if="isModalOpen" class="modal-backdrop" @click.self="closeModal">
      <div class="modal-card">
        <div class="modal-header">
          <h2>新增工作日誌</h2>
          <button type="button" class="btn-x" @click="closeModal">✕</button>
        </div>

        <form class="modal-form" @submit.prevent="submitNewLog">
          <div class="form-grid">
            <div class="field">
              <label>日期（民國年/月/日，例行以此日為開始日）*</label>
              <input v-model.trim="form.rocDate" type="text" placeholder="115/12/29" required />
            </div>

            <div class="field">
              <label>單位 *</label>
              <input v-model.trim="form.department" type="text" :readonly="!isExecutive" required />
            </div>

            <div class="field">
              <label>專案類別 *</label>
              <select v-model="form.category" required>
                <option value="P">P（專案）</option>
                <option value="R">R（例行作業）</option>
              </select>
            </div>

            <div class="field">
              <label>單次工時（小時）*</label>
              <input v-model.number="form.hours" type="number" step="0.5" min="0.5" max="24" required />
            </div>

            <div class="field span-2">
              <label>專案/作業名稱 *</label>
              <input v-model.trim="form.projectName" type="text" placeholder="例如：A19 疏運人流檢核 / 綠線看板測試" required />
            </div>

            <div class="field span-2">
              <label>工作內容 *</label>
              <textarea v-model.trim="form.content" rows="4" placeholder="請填寫執行重點、異常處理或交接事項..." required></textarea>
            </div>

            <div class="field span-2">
              <label>例行頻率（選「無」則只寫入單次工作日誌；選日／週／月則依開始日期至結束日期精算工作天數）</label>
              <select v-model="form.routineFrequency">
                <option value="NONE">無（單次工作日誌）</option>
                <option value="DAILY">日例行（單次工時 × 區間工作天數）</option>
                <option value="WEEKLY">週例行（單次工時 × 區間工作天數 ÷ 5）</option>
                <option value="MONTHLY">月例行（單次工時 × 1）</option>
              </select>
            </div>

            <div class="field span-2">
              <label class="proxy-check">
                <input type="checkbox" v-model="form.isLeaveProxy" />
                <span>請假代理（勾選後標記此項工作為代理請假同仁處理）</span>
              </label>
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-ghost" @click="closeModal">取消</button>
            <button type="submit" class="btn-primary" :disabled="isSubmitting">
              {{ isSubmitting ? '寫入中...' : '送出' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 修改例行工作 Modal（精算到日 + 快捷鍵） -->
    <div v-if="isEditRoutineOpen" class="modal-backdrop" @click.self="closeEditRoutineModal">
      <div class="modal-card">
        <div class="modal-header">
          <h2>修改例行工作</h2>
          <button type="button" class="btn-x" @click="closeEditRoutineModal">✕</button>
        </div>

        <form class="modal-form" @submit.prevent="submitEditRoutine">
          <div class="form-grid">
            <div class="field span-2">
              <label class="routine-check">
                <input
                  type="checkbox"
                  v-model="editRoutineForm.applyToday"
                  @change="onToggleApplyToday"
                />
                <span>今日起生效</span>
              </label>
            </div>

            <div class="field span-2">
              <div class="date-label-row">
                <label>新版本生效日期（舊版自動於前一日截止）*</label>
                <span class="date-roc-hint mono">民國 {{ formatRocDateFromIso(editRoutineForm.effectiveDate) || '--' }}</span>
              </div>
              <input
                v-model.trim="editRoutineForm.effectiveDate"
                type="date"
                class="date-input-dark"
                :disabled="editRoutineForm.applyToday"
                required
              />
              <div class="quick-date-row">
                <button type="button" class="chip-btn" :disabled="editRoutineForm.applyToday" @click="setEditDatePreset('today')">今日</button>
                <button type="button" class="chip-btn" :disabled="editRoutineForm.applyToday" @click="setEditDatePreset('tomorrow')">明日</button>
                <button type="button" class="chip-btn" :disabled="editRoutineForm.applyToday" @click="setEditDatePreset('nextMonth1')">下月 1 號</button>
                <button type="button" class="chip-btn" :disabled="editRoutineForm.applyToday" @click="setEditDatePreset('nextMonth15')">下月 15 號</button>
              </div>
            </div>

            <div class="field">
              <label>專案類別 *</label>
              <select v-model="editRoutineForm.category" required>
                <option value="P">P（專案）</option>
                <option value="R">R（例行作業）</option>
              </select>
            </div>

            <div class="field">
              <label>例行頻率 *</label>
              <select v-model="editRoutineForm.frequency" required>
                <option value="DAILY">日例行</option>
                <option value="WEEKLY">週例行</option>
                <option value="MONTHLY">月例行</option>
              </select>
            </div>

            <div class="field">
              <label>單次工時（小時）*</label>
              <input v-model.number="editRoutineForm.hours" type="number" step="0.5" min="0.5" max="24" required />
            </div>

            <div class="field">
              <label>單位</label>
              <input v-model.trim="editRoutineForm.dept" type="text" readonly />
            </div>

            <div class="field span-2">
              <label>專案/作業名稱 *</label>
              <input v-model.trim="editRoutineForm.projectName" type="text" required />
            </div>

            <div class="field span-2">
              <label>工作內容 *</label>
              <textarea v-model.trim="editRoutineForm.content" rows="4" required></textarea>
            </div>

            <div class="field span-2">
              <label class="proxy-check">
                <input type="checkbox" v-model="editRoutineForm.isLeaveProxy" />
                <span>請假代理（勾選後標記此項工作為代理請假同仁處理）</span>
              </label>
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-ghost" @click="closeEditRoutineModal">取消</button>
            <button type="submit" class="btn-primary" :disabled="isSubmitting">
              {{ isSubmitting ? '更新中...' : '確認修改' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 結束例行工作 Modal（只寫入 endDate，保留歷史資料） -->
    <div v-if="isEndRoutineOpen" class="modal-backdrop" @click.self="closeEndRoutineModal">
      <div class="modal-card modal-sm">
        <div class="modal-header">
          <h2>結束例行工作</h2>
          <button type="button" class="btn-x" @click="closeEndRoutineModal">✕</button>
        </div>

        <form class="modal-form" @submit.prevent="submitEndRoutine">
          <div class="form-grid">
            <div class="field span-2">
              <div class="end-summary">
                將結束：<strong>{{ endRoutineTarget?.projectName }}</strong>（{{ endRoutineTarget?.name }}）
              </div>
              <div class="date-label-row">
                <label>結束日期（此日期之後不再計入工時，歷史資料保留）*</label>
                <span class="date-roc-hint mono">民國 {{ formatRocDateFromIso(endRoutineDate) || '--' }}</span>
              </div>
              <input v-model.trim="endRoutineDate" type="date" class="date-input-dark" required />
              <div class="quick-date-row">
                <button type="button" class="chip-btn" @click="setEndDatePreset('today')">今日</button>
                <button type="button" class="chip-btn" @click="setEndDatePreset('yesterday')">昨日</button>
                <button type="button" class="chip-btn" @click="setEndDatePreset('monthEnd')">本月最後一天</button>
                <button type="button" class="chip-btn" @click="setEndDatePreset('nextMonthEnd')">下月最後一天</button>
              </div>
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-ghost" @click="closeEndRoutineModal">取消</button>
            <button type="submit" class="btn-warn" :disabled="isSubmitting">
              {{ isSubmitting ? '處理中...' : '確認結束' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 刪除例行工作 Modal（永久移除該列，不再呈現） -->
    <div v-if="isHardDeleteOpen" class="modal-backdrop" @click.self="closeHardDeleteModal">
      <div class="modal-card modal-sm">
        <div class="modal-header">
          <h2>刪除例行工作</h2>
          <button type="button" class="btn-x" @click="closeHardDeleteModal">✕</button>
        </div>

        <form class="modal-form" @submit.prevent="submitHardDeleteRoutine">
          <div class="form-grid">
            <div class="field span-2">
              <div class="del-summary">
                確定要<strong>永久刪除</strong>：<strong>{{ hardDeleteTarget?.projectName }}</strong>（{{ hardDeleteTarget?.name }}）？
                <div class="del-sub">刪除資料移除。若只是停止後續工作，請改用「結束」。</div>
              </div>
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-ghost" @click="closeHardDeleteModal">取消</button>
            <button type="submit" class="btn-danger" :disabled="isSubmitting">
              {{ isSubmitting ? '刪除中...' : '確認永久刪除' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import {
  normalizeWorklogRole,
  fetchWorklogDashboard,
  createWorklogRecord,
  updateRoutineWorklog,
  deleteRoutineWorklog,
  hardDeleteRoutineWorklog
} from '../services/worklogService.js';

const PAGE_SIZE = 10;

const props = defineProps({
  operator: { type: Object, default: () => ({}) }
});
defineEmits(['back-to-portal']);

const isLoading = ref(false);
const isSubmitting = ref(false);
const errorMsg = ref('');
const toastMsg = ref('');
const isModalOpen = ref(false);

const availableMonths = ref([]);
const selectedMonth = ref('');
const monthWorkdays = ref(22);
const calendarSource = ref('');
const employees = ref([]);
const logs = ref([]);
const routines = ref([]);
const virtualRoutines = ref([]);

const selectedDept = ref('ALL');
const selectedEmpIds = ref([]);
const selectedCategory = ref('ALL');
const keyword = ref('');

const isEmpDropdownOpen = ref(false);
const empSearch = ref('');
const empDropdownRef = ref(null);
const checkedIds = ref([]);
const currentPage = ref(1);

const isEditRoutineOpen = ref(false);
const editRoutineForm = ref({
  id: '',
  dept: '',
  applyToday: false,
  effectiveDate: '',
  category: 'R',
  frequency: 'MONTHLY',
  projectName: '',
  content: '',
  hours: 1,
  isLeaveProxy: false
});

const isEndRoutineOpen = ref(false);
const endRoutineTarget = ref(null);
const endRoutineDate = ref('');

const isHardDeleteOpen = ref(false);
const hardDeleteTarget = ref(null);

const viewerEmpId = computed(() => String(props.operator?.employeeId || props.operator?.empId || '').trim().toUpperCase());
const viewerDept = computed(() => String(props.operator?.department || props.operator?.dept || '').trim());
const viewerRole = computed(() => normalizeWorklogRole(props.operator));

const isExecutive = computed(() => viewerRole.value === 'ADMIN');
const isSectionChief = computed(() => viewerRole.value === 'SECTION');

const roleLabel = computed(() => {
  if (isExecutive.value) return '主管權限';
  if (isSectionChief.value) return `課長（${viewerDept.value || '同課'}）`;
  return '一般同仁（僅本人）';
});

const operatorDisplay = computed(() => {
  const n = props.operator?.name || '同仁';
  return viewerEmpId.value ? `${n} (${viewerEmpId.value})` : n;
});

const validAvailableMonths = computed(() =>
  (availableMonths.value || []).filter(m => /^\d{4}-\d{2}$/.test(String(m || '')))
);

const todayIso_ = computed(() => toIsoDate_(new Date()));

const defaultEffectiveDate_ = computed(() => {
  const todayIso = todayIso_.value;
  if (selectedMonth.value && /^\d{4}-\d{2}$/.test(selectedMonth.value)) {
    if (todayIso.startsWith(selectedMonth.value)) return todayIso;
    return `${selectedMonth.value}-01`;
  }
  return todayIso;
});

function showToast_(msg) {
  toastMsg.value = msg;
  clearTimeout(showToast_._timer);
  showToast_._timer = setTimeout(() => { toastMsg.value = ''; }, 2600);
}

function toIsoDate_(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getBaseMonthParts_() {
  const m = String(selectedMonth.value || '').match(/^(\d{4})-(\d{2})$/);
  if (m) return { year: Number(m[1]), monthIdx: Number(m[2]) - 1 };
  const now = new Date();
  return { year: now.getFullYear(), monthIdx: now.getMonth() };
}

function setEditDatePreset(mode) {
  editRoutineForm.value.applyToday = false;
  const now = new Date();
  if (mode === 'today') {
    editRoutineForm.value.effectiveDate = toIsoDate_(now);
    return;
  }
  if (mode === 'tomorrow') {
    editRoutineForm.value.effectiveDate = toIsoDate_(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
    return;
  }
  const { year, monthIdx } = getBaseMonthParts_();
  if (mode === 'nextMonth1') {
    editRoutineForm.value.effectiveDate = toIsoDate_(new Date(year, monthIdx + 1, 1));
  } else if (mode === 'nextMonth15') {
    editRoutineForm.value.effectiveDate = toIsoDate_(new Date(year, monthIdx + 1, 15));
  }
}

function setEndDatePreset(mode) {
  const now = new Date();
  if (mode === 'today') {
    endRoutineDate.value = toIsoDate_(now);
    return;
  }
  if (mode === 'yesterday') {
    endRoutineDate.value = toIsoDate_(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    return;
  }
  const { year, monthIdx } = getBaseMonthParts_();
  if (mode === 'monthEnd') {
    endRoutineDate.value = toIsoDate_(new Date(year, monthIdx + 1, 0));
  } else if (mode === 'nextMonthEnd') {
    endRoutineDate.value = toIsoDate_(new Date(year, monthIdx + 2, 0));
  }
}

function toRocDate_(date = new Date()) {
  const rocYear = date.getFullYear() - 1911;
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${rocYear}/${m}/${d}`;
}

function rocDateToIso_(rocStr) {
  const m = String(rocStr || '').trim().match(/^0*(\d{2,4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (!m) return '';
  let y = Number(m[1]);
  if (y < 1912) y += 1911;
  return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
}

function formatRocDateFromIso(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return `${Number(m[1]) - 1911}/${m[2]}/${m[3]}`;
}

function formatRocMonth(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  return `${Number(m[1]) - 1911}/${m[2]}`;
}

function isLeaveProxyRow(row) {
  return String(row?.remark || '').includes('請假代理');
}

function isRoutineNotEndedToday_(rt) {
  const endIso = String(rt?.endDate || '').trim();
  if (!endIso) return true;
  return endIso >= todayIso_.value;
}

function getWeekdaysInMonth_(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return 22;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  let count = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, monthIdx, d).getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

function getRoutineMultiplier_(rt, ym) {
  const freq = String(rt?.frequency || 'MONTHLY').trim().toUpperCase();
  if (typeof rt?.periodMultiplier === 'number') return rt.periodMultiplier;
  const workdays = Number(monthWorkdays.value) > 0 ? Number(monthWorkdays.value) : getWeekdaysInMonth_(ym);
  if (freq === 'DAILY') return workdays;
  if (freq === 'WEEKLY') return Math.round((workdays / 5) * 100) / 100;
  return 1;
}

function formatFreqLabel(freq) {
  const f = String(freq || 'MONTHLY').trim().toUpperCase();
  if (f === 'DAILY') return '例行作業-日';
  if (f === 'WEEKLY') return '例行作業-週';
  return '例行作業-月';
}

function calcRoutinePeriodHours(rt) {
  if (typeof rt?.periodHours === 'number') return rt.periodHours;
  return (Number(rt?.hours) || 0) * getRoutineMultiplier_(rt, selectedMonth.value);
}

const form = ref({
  rocDate: toRocDate_(),
  department: viewerDept.value,
  category: 'R',
  projectName: '',
  content: '',
  hours: 1,
  routineFrequency: 'NONE',
  isLeaveProxy: false
});

function openCreateModal() {
  form.value = {
    rocDate: toRocDate_(),
    department: viewerDept.value,
    category: 'R',
    projectName: '',
    content: '',
    hours: 1,
    routineFrequency: 'NONE',
    isLeaveProxy: false
  };
  isModalOpen.value = true;
}

function closeModal() { isModalOpen.value = false; }

function openEditRoutineModal(rt) {
  editRoutineForm.value = {
    id: rt.id,
    dept: rt.dept || viewerDept.value,
    applyToday: false,
    effectiveDate: defaultEffectiveDate_.value,
    category: rt.category || 'R',
    frequency: rt.frequency || 'MONTHLY',
    projectName: rt.projectName || '',
    content: rt.content || '',
    hours: Number(rt.hours) || 1,
    isLeaveProxy: isLeaveProxyRow(rt)
  };
  isEditRoutineOpen.value = true;
}

function onToggleApplyToday() {
  if (editRoutineForm.value.applyToday) {
    editRoutineForm.value.effectiveDate = defaultEffectiveDate_.value;
  }
}

function closeEditRoutineModal() { isEditRoutineOpen.value = false; }

async function submitEditRoutine() {
  isSubmitting.value = true;
  errorMsg.value = '';
  try {
    const targetEffectiveDate = editRoutineForm.value.applyToday
      ? defaultEffectiveDate_.value
      : editRoutineForm.value.effectiveDate;

    const res = await updateRoutineWorklog({
      id: editRoutineForm.value.id,
      dept: editRoutineForm.value.dept,
      effectiveDate: targetEffectiveDate,
      effectiveMonth: targetEffectiveDate.slice(0, 7),
      category: editRoutineForm.value.category,
      frequency: editRoutineForm.value.frequency,
      routineFrequency: editRoutineForm.value.frequency,
      projectName: editRoutineForm.value.projectName,
      content: editRoutineForm.value.content,
      hours: editRoutineForm.value.hours,
      remark: editRoutineForm.value.isLeaveProxy ? '請假代理' : ''
    });

    const nextYm = (res?.startDate || targetEffectiveDate).slice(0, 7);
    closeEditRoutineModal();
    await new Promise(r => setTimeout(r, 300));
    await loadDashboard(true, nextYm);
    showToast_(`已建立新版本（生效日：${formatRocDateFromIso(res?.startDate || targetEffectiveDate)}）`);
  } catch (err) {
    errorMsg.value = err.message || '修改例行工作失敗';
  } finally {
    isSubmitting.value = false;
  }
}

function openEndRoutineModal(rt) {
  endRoutineTarget.value = rt;
  endRoutineDate.value = defaultEffectiveDate_.value;
  isEndRoutineOpen.value = true;
}

function closeEndRoutineModal() {
  isEndRoutineOpen.value = false;
  endRoutineTarget.value = null;
}

async function submitEndRoutine() {
  if (!endRoutineTarget.value) return;
  isSubmitting.value = true;
  errorMsg.value = '';
  try {
    const res = await deleteRoutineWorklog({
      id: endRoutineTarget.value.id,
      endDate: endRoutineDate.value,
      endMonth: endRoutineDate.value.slice(0, 7)
    });
    const endYm = (res?.endDate || endRoutineDate.value).slice(0, 7);
    closeEndRoutineModal();
    await new Promise(r => setTimeout(r, 300));
    await loadDashboard(true, endYm);
    showToast_(`已設定結束日期（${formatRocDateFromIso(res?.endDate || endRoutineDate.value)}）`);
  } catch (err) {
    errorMsg.value = err.message || '結束例行工作失敗';
  } finally {
    isSubmitting.value = false;
  }
}

function openHardDeleteRoutineModal(rt) {
  hardDeleteTarget.value = rt;
  isHardDeleteOpen.value = true;
}

function closeHardDeleteModal() {
  isHardDeleteOpen.value = false;
  hardDeleteTarget.value = null;
}

async function submitHardDeleteRoutine() {
  if (!hardDeleteTarget.value) return;
  isSubmitting.value = true;
  errorMsg.value = '';
  try {
    await hardDeleteRoutineWorklog({ id: hardDeleteTarget.value.id });
    closeHardDeleteModal();
    await new Promise(r => setTimeout(r, 300));
    await loadDashboard(true);
    showToast_('已永久刪除該筆例行工作');
  } catch (err) {
    errorMsg.value = err.message || '刪除例行工作失敗';
  } finally {
    isSubmitting.value = false;
  }
}

const visibleDepartments = computed(() => {
  const set = new Set();
  employees.value.forEach(e => { const d = String(e.dept || '').trim(); if (d) set.add(d); });
  logs.value.forEach(r => { const d = String(r.dept || '').trim(); if (d) set.add(d); });
  virtualRoutines.value.forEach(rt => { const d = String(rt.dept || '').trim(); if (d) set.add(d); });
  if (viewerDept.value) set.add(viewerDept.value);
  let list = Array.from(set);
  if (!isExecutive.value) list = list.filter(d => d === viewerDept.value);
  return list.sort((a, b) => a.localeCompare(b, 'zh-Hant'));
});

const visibleEmployees = computed(() => {
  const baseMap = new Map();
  employees.value.forEach(e => {
    const id = String(e.empId || '').trim().toUpperCase();
    if (id) baseMap.set(id, { empId: id, name: e.name || id, dept: e.dept || '' });
  });
  logs.value.forEach(r => {
    const id = String(r.empId || '').trim().toUpperCase();
    if (id && !baseMap.has(id)) baseMap.set(id, { empId: id, name: r.name || id, dept: r.dept || '' });
  });
  virtualRoutines.value.forEach(rt => {
    const id = String(rt.empId || '').trim().toUpperCase();
    if (id && !baseMap.has(id)) baseMap.set(id, { empId: id, name: rt.name || id, dept: rt.dept || '' });
  });

  let list = Array.from(baseMap.values());
  if (!isExecutive.value) {
    if (isSectionChief.value) list = list.filter(e => e.dept === viewerDept.value);
    else list = list.filter(e => e.empId === viewerEmpId.value);
  }
  if (selectedDept.value !== 'ALL') list = list.filter(e => e.dept === selectedDept.value);
  return list.sort((a, b) => a.empId.localeCompare(b.empId));
});

const filteredDropdownEmployees = computed(() => {
  const q = empSearch.value.toLowerCase();
  if (!q) return visibleEmployees.value;
  return visibleEmployees.value.filter(e => `${e.name} ${e.empId} ${e.dept || ''}`.toLowerCase().includes(q));
});

const selectedEmployeesSummary = computed(() => {
  if (selectedEmpIds.value.length === 0) return '全部人員';
  if (selectedEmpIds.value.length === 1) {
    const found = visibleEmployees.value.find(e => e.empId === selectedEmpIds.value[0]);
    return found ? found.name : selectedEmpIds.value[0];
  }
  return `已選 ${selectedEmpIds.value.length} 人`;
});

function toggleEmpDropdown() {
  isEmpDropdownOpen.value = !isEmpDropdownOpen.value;
  if (!isEmpDropdownOpen.value) empSearch.value = '';
}

function handleOutsideClick(e) {
  if (!isEmpDropdownOpen.value) return;
  if (empDropdownRef.value && !empDropdownRef.value.contains(e.target)) {
    isEmpDropdownOpen.value = false;
    empSearch.value = '';
  }
}

watch(selectedDept, () => {
  const allowedSet = new Set(visibleEmployees.value.map(e => e.empId));
  selectedEmpIds.value = selectedEmpIds.value.filter(id => allowedSet.has(id));
});

function selectAllVisibleEmployees() { selectedEmpIds.value = filteredDropdownEmployees.value.map(e => e.empId); }
function clearSelectedEmployees() { selectedEmpIds.value = []; }

const filteredRoutines = computed(() => {
  return routines.value.filter(rt => {
    const rtEmpId = String(rt.empId || '').trim().toUpperCase();
    if (!viewerEmpId.value || rtEmpId !== viewerEmpId.value) return false;
    if (!isRoutineNotEndedToday_(rt)) return false;
    if (selectedDept.value !== 'ALL' && rt.dept !== selectedDept.value) return false;
    if (selectedCategory.value !== 'ALL' && rt.category !== selectedCategory.value) return false;
    if (keyword.value) {
      const q = keyword.value.toLowerCase();
      if (!`${rt.projectName} ${rt.content} ${rt.name} ${rt.remark || ''}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
});

const filteredLogs = computed(() => {
  return logs.value.filter(r => {
    const rowEmpId = String(r.empId || '').trim().toUpperCase();
    if (!isExecutive.value) {
      if (isSectionChief.value && r.dept !== viewerDept.value) return false;
      if (!isSectionChief.value && rowEmpId !== viewerEmpId.value) return false;
    }
    if (selectedDept.value !== 'ALL' && r.dept !== selectedDept.value) return false;
    if (selectedEmpIds.value.length > 0 && !selectedEmpIds.value.includes(rowEmpId)) return false;
    if (selectedCategory.value !== 'ALL' && r.category !== selectedCategory.value) return false;
    if (keyword.value) {
      const q = keyword.value.toLowerCase();
      if (!`${r.projectName} ${r.content} ${r.name} ${r.remark || ''}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
});

const routineVirtualRows = computed(() => {
  if (!selectedMonth.value) return [];
  const sourceRoutines = virtualRoutines.value.length > 0 ? virtualRoutines.value : routines.value;

  return sourceRoutines
    .filter(rt => {
      const rtEmpId = String(rt.empId || '').trim().toUpperCase();
      if (!isExecutive.value) {
        if (isSectionChief.value && rt.dept !== viewerDept.value) return false;
        if (!isSectionChief.value && rtEmpId !== viewerEmpId.value) return false;
      }
      if (selectedDept.value !== 'ALL' && rt.dept !== selectedDept.value) return false;
      if (selectedEmpIds.value.length > 0 && !selectedEmpIds.value.includes(rtEmpId)) return false;
      if (selectedCategory.value !== 'ALL' && rt.category !== selectedCategory.value) return false;
      if (keyword.value) {
        const q = keyword.value.toLowerCase();
        if (!`${rt.projectName} ${rt.content} ${rt.name} ${rt.remark || ''}`.toLowerCase().includes(q)) return false;
      }
      return true;
    })
    .map(rt => {
      const freq = String(rt.frequency || 'MONTHLY').trim().toUpperCase();
      const totalH = calcRoutinePeriodHours(rt);
      return {
        id: `RT-VIRT-${selectedMonth.value}-${rt.id}`,
        rocDate: formatFreqLabel(freq),
        empId: rt.empId,
        name: rt.name,
        dept: rt.dept,
        category: rt.category,
        projectName: rt.projectName,
        content: rt.content,
        remark: rt.remark || '',
        hours: totalH,
        isRoutineVirtual: true
      };
    });
});

const displayRows = computed(() => [...filteredLogs.value, ...routineVirtualRows.value]);
watch(displayRows, rows => { checkedIds.value = rows.map(r => r.id); }, { immediate: true });

// 分頁計算（每頁最多 10 筆）
const totalPages = computed(() => Math.max(1, Math.ceil(displayRows.value.length / PAGE_SIZE)));
const pageStartIndex = computed(() => (currentPage.value - 1) * PAGE_SIZE);
const pageEndIndex = computed(() => Math.min(displayRows.value.length, pageStartIndex.value + PAGE_SIZE));
const pagedRows = computed(() => displayRows.value.slice(pageStartIndex.value, pageEndIndex.value));

const paginationItems = computed(() => {
  const total = totalPages.value;
  const curr = currentPage.value;
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = new Set([1, total, curr - 1, curr, curr + 1]);
  const sorted = Array.from(pages).filter(p => p >= 1 && p <= total).sort((a, b) => a - b);
  const result = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) result.push('...');
    result.push(sorted[i]);
  }
  return result;
});

function goToPage(page) {
  currentPage.value = Math.min(Math.max(1, Number(page) || 1), totalPages.value);
}

watch([selectedMonth, selectedDept, selectedEmpIds, selectedCategory, keyword], () => {
  currentPage.value = 1;
});

watch(totalPages, t => {
  if (currentPage.value > t) currentPage.value = t;
});

const checkedIdSet = computed(() => new Set(checkedIds.value));
const checkedLogs = computed(() => displayRows.value.filter(r => checkedIdSet.value.has(r.id)));
const isAllFilteredChecked = computed(() => displayRows.value.length > 0 && displayRows.value.every(r => checkedIdSet.value.has(r.id)));

function isRowChecked(id) { return checkedIdSet.value.has(id); }
function toggleRowCheck(id) {
  const next = new Set(checkedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  checkedIds.value = Array.from(next);
}
function toggleCheckAllFiltered() {
  if (isAllFilteredChecked.value) {
    const visibleSet = new Set(displayRows.value.map(r => r.id));
    checkedIds.value = checkedIds.value.filter(id => !visibleSet.has(id));
  } else {
    const next = new Set(checkedIds.value);
    displayRows.value.forEach(r => next.add(r.id));
    checkedIds.value = Array.from(next);
  }
}

const totalHours = computed(() => displayRows.value.reduce((s, r) => s + (Number(r.hours) || 0), 0));
const monthlyAvgHours = computed(() => totalHours.value / (Number(monthWorkdays.value) || 22));

async function loadDashboard(forceRefresh = false, overrideMonth = '') {
  isLoading.value = true;
  errorMsg.value = '';
  try {
    if (overrideMonth && /^\d{4}-\d{2}$/.test(overrideMonth)) {
      selectedMonth.value = overrideMonth;
    }

    const data = await fetchWorklogDashboard({
      operator: props.operator,
      month: selectedMonth.value,
      forceRefresh
    });

    availableMonths.value = Array.isArray(data.availableMonths) ? data.availableMonths : [];
    const isValidCurrent = /^\d{4}-\d{2}$/.test(String(selectedMonth.value || ''));
    if (!isValidCurrent) {
      if (data.selectedMonth && /^\d{4}-\d{2}$/.test(String(data.selectedMonth))) {
        selectedMonth.value = data.selectedMonth;
      } else if (validAvailableMonths.value.length > 0) {
        selectedMonth.value = validAvailableMonths.value[0];
      }
    }

    monthWorkdays.value = Number(data.monthWorkdays) > 0
      ? Number(data.monthWorkdays)
      : getWeekdaysInMonth_(selectedMonth.value);
    calendarSource.value = String(data.calendarSource || 'fallback');

    employees.value = Array.isArray(data.employees) ? data.employees : [];
    logs.value = Array.isArray(data.logs) ? data.logs : [];
    routines.value = Array.isArray(data.routines) ? data.routines : [];
    virtualRoutines.value = Array.isArray(data.virtualRoutines) ? data.virtualRoutines : [];

    const allowedSet = new Set(visibleEmployees.value.map(e => e.empId));
    selectedEmpIds.value = selectedEmpIds.value.filter(id => allowedSet.has(id));
    currentPage.value = 1;
  } catch (err) {
    errorMsg.value = err.message || '無法連線至 GAS';
  } finally {
    isLoading.value = false;
  }
}

async function submitNewLog() {
  isSubmitting.value = true;
  errorMsg.value = '';
  try {
    const isRoutine = form.value.routineFrequency !== 'NONE';
    const isoStart = rocDateToIso_(form.value.rocDate);
    await createWorklogRecord({
      operator: props.operator,
      record: {
        ...form.value,
        startDate: isoStart,
        startMonth: isoStart ? isoStart.slice(0, 7) : '',
        remark: form.value.isLeaveProxy ? '請假代理' : '',
        saveAsRoutine: isRoutine,
        routineFrequency: isRoutine ? form.value.routineFrequency : ''
      }
    });
    closeModal();
    await new Promise(r => setTimeout(r, 300));
    await loadDashboard(true, isoStart ? isoStart.slice(0, 7) : '');
    showToast_(isRoutine ? `已新增${formatFreqLabel(form.value.routineFrequency)}` : '已新增工作日誌');
  } catch (err) {
    errorMsg.value = err.message || '送出失敗';
  } finally {
    isSubmitting.value = false;
  }
}

function exportCheckedPdf() {
  const rows = checkedLogs.value;
  if (!rows.length) return;
  const uniqueNames = Array.from(new Set(rows.map(r => `${r.name} (${r.empId})`)));
  const scopeLabel = uniqueNames.length === 1 ? uniqueNames[0] : `${uniqueNames.length} 位人員彙整`;
  const sumHours = rows.reduce((s, r) => s + (Number(r.hours) || 0), 0).toFixed(1);

  const htmlRows = rows.map(r => `
    <tr>
      <td>${escapeHtml_(r.rocDate)}</td>
      <td>${escapeHtml_(r.name)} (${escapeHtml_(r.empId)})${isLeaveProxyRow(r) ? ' [請假代理]' : ''}</td>
      <td>${escapeHtml_(r.dept)}</td>
      <td>${escapeHtml_(r.category)}</td>
      <td>${escapeHtml_(r.projectName)}</td>
      <td>${escapeHtml_(r.content)}</td>
      <td style="text-align:right">${Number(r.hours || 0).toFixed(1)}</td>
    </tr>
  `).join('');

  const win = window.open('', '_blank');
  if (!win) {
    errorMsg.value = '瀏覽器阻擋了彈出視窗，請允許此網站的彈出式視窗後再匯出。';
    return;
  }

  win.document.write(`
    <html><head><title>工作日誌彙整</title>
    <style>
      body{font-family:"Microsoft JhengHei",sans-serif;padding:24px;color:#111}
      h2{margin:0 0 6px} .meta{color:#444;font-size:13px;margin-bottom:14px}
      table{width:100%;border-collapse:collapse;font-size:12px}
      th,td{border:1px solid #888;padding:6px 8px;vertical-align:top}
      th{background:#f1f5f9}
    </style></head><body>
      <h2>桃園捷運工作日誌彙整報表</h2>
      <div class="meta">對象：${escapeHtml_(scopeLabel)} | 月份：${formatRocMonth(selectedMonth.value)} | 工作天：${monthWorkdays.value} 天 | 勾選筆數：${rows.length} | 總工時：${sumHours} hr</div>
      <table><thead><tr><th>日期/頻率</th><th>人員</th><th>單位</th><th>類別</th><th>專案/作業名稱</th><th>工作內容</th><th>工時</th></tr></thead><tbody>${htmlRows}</tbody></table>
      <script>window.onload=()=>window.print();<\/script>
    </body></html>
  `);
  win.document.close();
}

function exportCheckedCsv() {
  const rows = checkedLogs.value;
  if (!rows.length) return;
  const headers = ['日期/頻率', '員工編號', '姓名', '單位', '類別', '備註/代理', '專案/作業名稱', '工作內容', '當月工時'];
  const lines = [
    headers.join(','),
    ...rows.map(r => [r.rocDate, r.empId, r.name, r.dept, r.category, r.remark || '', r.projectName, r.content, r.hours].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
  ];
  const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `worklog_${selectedMonth.value || 'all'}_checked.csv`;
  a.click();
}

function escapeHtml_(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

onMounted(() => {
  document.addEventListener('click', handleOutsideClick);
  loadDashboard(false);
});

onBeforeUnmount(() => {
  document.removeEventListener('click', handleOutsideClick);
});
</script>

<style scoped>
.worklog-shell { min-height: 100vh; background: #070d19; color: #f8fafc; padding: 18px; display: flex; flex-direction: column; gap: 14px; }
.wl-topbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; background: rgba(15,23,42,0.92); border: 1px solid rgba(56,189,248,0.28); border-radius: 14px; padding: 14px 18px; }
.wl-toast { background: rgba(16,185,129,0.16); border: 1px solid rgba(52,211,153,0.45); color: #a7f3d0; padding: 8px 14px; border-radius: 10px; font-size: 12.5px; font-weight: 700; }
.wl-left { display: flex; align-items: center; gap: 12px; }
.wl-title { margin: 0; font-size: 19px; font-weight: 800; }
.wl-sub { font-size: 12px; color: #94a3b8; }
.wl-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.btn-back, .btn-ghost, .btn-refresh { background: rgba(255,255,255,0.08); border: 1px solid rgba(148,163,184,0.3); color: #e2e8f0; padding: 7px 12px; border-radius: 8px; font-size: 12.5px; font-weight: 700; cursor: pointer; }
.btn-primary { background: #0ea5e9; border: none; color: #070d19; padding: 8px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 800; cursor: pointer; }
.btn-warn { background: rgba(245,158,11,0.22); border: 1px solid rgba(251,191,36,0.55); color: #fde68a; padding: 8px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 800; cursor: pointer; }
.btn-danger { background: rgba(239,68,68,0.2); border: 1px solid rgba(248,113,113,0.55); color: #fecaca; padding: 8px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 800; cursor: pointer; }
.btn-export { background: rgba(16,185,129,0.18); border: 1px solid rgba(52,211,153,0.5); color: #6ee7b7; padding: 8px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 800; cursor: pointer; }
.btn-primary:disabled, .btn-warn:disabled, .btn-danger:disabled, .btn-export:disabled, .btn-ghost:disabled { opacity: 0.45; cursor: not-allowed; }

.wl-filters { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; background: rgba(15,23,42,0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 12px 14px; }
.filter-item { display: flex; flex-direction: column; gap: 4px; min-width: 150px; }
.filter-item.grow { flex: 1; min-width: 180px; }
.filter-item label { font-size: 11px; color: #94a3b8; font-weight: 700; }
.filter-item select, .filter-item input { background: #070d19; border: 1px solid rgba(148,163,184,0.28); color: #f8fafc; padding: 7px 10px; border-radius: 8px; font-size: 13px; }

.multi-person-box { position: relative; min-width: 210px; max-width: 260px; flex: 0 1 230px; }
.emp-dd-trigger { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 8px; background: #070d19; border: 1px solid rgba(148,163,184,0.28); color: #f8fafc; padding: 7px 10px; border-radius: 8px; font-size: 13px; cursor: pointer; text-align: left; }
.emp-dd-trigger.open, .emp-dd-trigger:hover { border-color: #38bdf8; }
.emp-dd-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.emp-dd-caret { color: #94a3b8; font-size: 11px; }
.emp-dd-menu { position: absolute; top: calc(100% + 4px); left: 0; min-width: 270px; width: 100%; background: #0f172a; border: 1px solid rgba(56,189,248,0.4); border-radius: 10px; box-shadow: 0 12px 28px rgba(0,0,0,0.55); z-index: 60; padding: 8px; display: flex; flex-direction: column; gap: 6px; }
.emp-dd-toolbar { display: flex; align-items: center; gap: 6px; }
.emp-dd-search { flex: 1; min-width: 0; background: #070d19; border: 1px solid rgba(148,163,184,0.28); color: #f8fafc; padding: 5px 8px; border-radius: 6px; font-size: 12px; }
.mini-link { background: transparent; border: none; color: #38bdf8; font-size: 11.5px; font-weight: 700; cursor: pointer; padding: 2px 4px; white-space: nowrap; }
.emp-dd-list { max-height: 220px; overflow-y: auto; display: flex; flex-direction: column; gap: 2px; }
.emp-dd-option { display: flex; align-items: center; gap: 6px; padding: 5px 7px; border-radius: 6px; font-size: 12.5px; cursor: pointer; user-select: none; }
.emp-dd-option:hover { background: rgba(56,189,248,0.14); }
.emp-dd-option input { margin: 0; cursor: pointer; }
.emp-dd-name { font-weight: 600; color: #f8fafc; }
.emp-dd-meta { margin-left: auto; font-size: 10.5px; color: #94a3b8; }
.emp-dd-empty { padding: 14px; text-align: center; font-size: 12px; color: #64748b; }

.wl-kpis { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
.kpi-card { background: rgba(15,23,42,0.85); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; }
.kpi-label { font-size: 12px; color: #94a3b8; font-weight: 700; }
.kpi-val { font-size: 22px; font-weight: 900; }
.cyan { color: #38bdf8; }
.mono { font-family: ui-monospace, monospace; }

.wl-routines { background: rgba(15,23,42,0.78); border: 1px solid rgba(56,189,248,0.22); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
.routine-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 13px; color: #e2e8f0; }
.routine-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
.routine-card { background: rgba(7,13,25,0.8); border: 1px solid rgba(148,163,184,0.2); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
.rt-top { display: flex; align-items: center; gap: 6px; font-size: 11.5px; }
.rt-emp { color: #94a3b8; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rt-hrs { color: #38bdf8; font-weight: 800; white-space: nowrap; }
.rt-title { font-size: 13px; font-weight: 700; color: #f8fafc; }
.rt-content { font-size: 12px; color: #cbd5e1; white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; flex: 1; }
.rt-meta { font-size: 11px; color: #64748b; }
.rt-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 4px; }
.rt-actions-3 { grid-template-columns: repeat(3, 1fr); }
.btn-rt-edit { background: rgba(14,165,233,0.16); border: 1px solid rgba(56,189,248,0.4); color: #7dd3fc; font-size: 11.5px; font-weight: 700; padding: 6px 8px; border-radius: 7px; cursor: pointer; }
.btn-rt-edit:hover { background: #0ea5e9; color: #070d19; }
.btn-rt-end { background: rgba(245,158,11,0.16); border: 1px solid rgba(251,191,36,0.45); color: #fde68a; font-size: 11.5px; font-weight: 700; padding: 6px 8px; border-radius: 7px; cursor: pointer; }
.btn-rt-end:hover { background: #f59e0b; color: #070d19; }
.btn-rt-del { background: rgba(239,68,68,0.14); border: 1px solid rgba(248,113,113,0.4); color: #fca5a5; font-size: 11.5px; font-weight: 700; padding: 6px 8px; border-radius: 7px; cursor: pointer; }
.btn-rt-del:hover { background: #ef4444; color: #ffffff; }

.freq-badge { font-size: 10.5px; font-weight: 800; padding: 2px 6px; border-radius: 5px; white-space: nowrap; }
.freq-DAILY { background: rgba(251,191,36,0.18); color: #fde68a; }
.freq-WEEKLY { background: rgba(52,211,153,0.18); color: #a7f3d0; }
.freq-MONTHLY { background: rgba(148,163,184,0.2); color: #e2e8f0; }

.wl-table-wrap { background: rgba(15,23,42,0.85); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; overflow: hidden; }
.wl-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.wl-table th, .wl-table td { padding: 10px 12px; border-bottom: 1px solid rgba(255,255,255,0.06); text-align: left; vertical-align: top; }
.wl-table th { font-size: 11.5px; color: #94a3b8; background: rgba(7,13,25,0.65); white-space: nowrap; }
.check-col { width: 40px; text-align: center !important; }
.check-col input { cursor: pointer; }
.row-unchecked { opacity: 0.48; }
.row-routine { background: rgba(14,165,233,0.06); }
.routine-pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 800; background: rgba(14,165,233,0.2); color: #7dd3fc; border: 1px solid rgba(56,189,248,0.35); white-space: nowrap; }
.proxy-pill { display: inline-block; margin-right: 6px; padding: 1px 6px; border-radius: 5px; font-size: 10.5px; font-weight: 800; background: rgba(245,158,11,0.2); color: #fde68a; border: 1px solid rgba(251,191,36,0.4); vertical-align: middle; white-space: nowrap; }
.proxy-pill-inline { margin-left: 6px; margin-right: 0; }
.wl-table td.num, .wl-table th.num { text-align: right; white-space: nowrap; }
.content-cell { max-width: 360px; white-space: pre-line; color: #cbd5e1; }
.muted { color: #64748b; font-size: 11.5px; }
.strong { font-weight: 700; color: #f8fafc; }
.cat-badge { font-family: ui-monospace, monospace; font-weight: 800; padding: 2px 7px; border-radius: 6px; font-size: 11.5px; }
.cat-P { background: rgba(192,132,252,0.2); color: #e9d5ff; }
.cat-R { background: rgba(56,189,248,0.2); color: #bae6fd; }
.wl-empty, .wl-error { padding: 32px; text-align: center; color: #94a3b8; }
.wl-error { color: #fca5a5; }

/* 桌機 / 手機顯示切換 */
.mobile-only { display: none; }

.wl-pagination { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding: 12px 14px; background: rgba(7,13,25,0.55); border-top: 1px solid rgba(255,255,255,0.06); }
.page-info { font-size: 12px; color: #94a3b8; }
.page-btns { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.page-btn { background: rgba(255,255,255,0.06); border: 1px solid rgba(148,163,184,0.28); color: #e2e8f0; padding: 5px 10px; border-radius: 7px; font-size: 12px; font-weight: 700; cursor: pointer; }
.page-btn:hover:not(:disabled) { border-color: #38bdf8; color: #7dd3fc; }
.page-btn.active { background: #0ea5e9; border-color: #0ea5e9; color: #070d19; }
.page-btn:disabled { opacity: 0.38; cursor: not-allowed; }
.page-ellipsis { padding: 0 4px; color: #64748b; font-size: 12px; }

.modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.68); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 999; }
.modal-card { width: 100%; max-width: 640px; max-height: 90vh; overflow-y: auto; background: #0f172a; border: 1px solid rgba(56,189,248,0.35); border-radius: 16px; padding: 18px 20px; }
.modal-sm { max-width: 440px; }
.modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }
.modal-header h2 { margin: 0; font-size: 17px; }
.btn-x { background: transparent; border: none; color: #94a3b8; font-size: 18px; cursor: pointer; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.field { display: flex; flex-direction: column; gap: 5px; }
.field.span-2 { grid-column: 1 / -1; }
.field label { font-size: 12px; color: #cbd5e1; font-weight: 700; }
.field input, .field select, .field textarea { background: #070d19; border: 1px solid rgba(148,163,184,0.3); color: #f8fafc; padding: 8px 10px; border-radius: 8px; font-size: 13px; }
.field input:disabled { opacity: 0.6; cursor: not-allowed; }
.date-label-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
.date-roc-hint { font-size: 11.5px; color: #7dd3fc; }
.date-input-dark { color-scheme: dark; }
.quick-date-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
.chip-btn { background: rgba(56,189,248,0.12); border: 1px solid rgba(56,189,248,0.32); color: #bae6fd; font-size: 11.5px; font-weight: 700; padding: 5px 10px; border-radius: 999px; cursor: pointer; }
.chip-btn:hover:not(:disabled) { background: #0ea5e9; color: #070d19; }
.chip-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.end-summary { font-size: 13px; color: #fef3c7; padding: 8px 10px; border-radius: 8px; background: rgba(245,158,11,0.12); border: 1px solid rgba(251,191,36,0.35); margin-bottom: 6px; }
.del-summary { font-size: 13px; color: #cbd5e1; padding: 10px 12px; border-radius: 8px; background: rgba(239,68,68,0.12); border: 1px solid rgba(248,113,113,0.35); }
.del-sub { margin-top: 6px; font-size: 12px; color: #fca5a5; line-height: 1.5; }
.routine-check { display: inline-flex !important; flex-direction: row !important; align-items: center; gap: 8px; font-size: 12.5px; color: #7dd3fc !important; cursor: pointer; padding: 8px 10px; border-radius: 8px; background: rgba(14,165,233,0.1); border: 1px solid rgba(56,189,248,0.3); }
.routine-check input { width: 15px; height: 15px; margin: 0; cursor: pointer; }
.proxy-check { display: inline-flex !important; flex-direction: row !important; align-items: center; gap: 8px; font-size: 12.5px; color: #fde68a !important; cursor: pointer; padding: 8px 10px; border-radius: 8px; background: rgba(245,158,11,0.12); border: 1px solid rgba(251,191,36,0.35); }
.proxy-check input { width: 15px; height: 15px; margin: 0; cursor: pointer; }
.modal-footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

/* 手機版專屬排版（<= 768px） */
@media (max-width: 768px) {
  .desktop-only { display: none; }
  .mobile-only { display: block; }

  .worklog-shell { padding: 12px; gap: 10px; }
  .wl-topbar { flex-direction: column; align-items: stretch; padding: 12px 14px; gap: 10px; }
  .wl-left { flex-wrap: wrap; gap: 8px; }
  .wl-title { font-size: 17px; }
  .wl-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .btn-create-full { grid-column: 1 / -1; padding: 10px 14px; }

  .wl-filters { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 10px 12px; }
  .filter-item { min-width: 0; }
  .multi-person-box, .filter-item.grow { grid-column: 1 / -1; max-width: none; flex: none; }
  .btn-refresh { grid-column: 1 / -1; padding: 9px 12px; }

  .wl-kpis { grid-template-columns: 1fr; gap: 8px; }
  .kpi-val { font-size: 19px; }

  .routine-grid { grid-template-columns: 1fr; }
  .rt-top { flex-wrap: wrap; }
  .rt-hrs { margin-left: auto; }

  .mobile-log-list { display: flex; flex-direction: column; gap: 8px; padding: 10px; }
  .mobile-select-bar { padding: 6px 8px; background: rgba(7,13,25,0.65); border-radius: 8px; border: 1px solid rgba(255,255,255,0.06); }
  .mobile-check-all { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #cbd5e1; font-weight: 700; cursor: pointer; }
  .mobile-check-all input { width: 16px; height: 16px; margin: 0; }

  .mobile-log-card { background: rgba(7,13,25,0.78); border: 1px solid rgba(148,163,184,0.18); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
  .mobile-log-card.row-routine { background: rgba(14,165,233,0.09); border-color: rgba(56,189,248,0.32); }
  .m-card-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .m-check-wrap { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; }
  .m-check-wrap input { width: 16px; height: 16px; margin: 0; }
  .m-date { font-size: 12.5px; color: #e2e8f0; font-weight: 700; }
  .m-badges { display: inline-flex; align-items: center; gap: 6px; }
  .m-hours { font-size: 13.5px; font-weight: 800; color: #38bdf8; }
  .m-card-person { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; font-size: 12.5px; color: #e2e8f0; }
  .m-dept { margin-left: 4px; padding: 1px 6px; border-radius: 5px; font-size: 11px; background: rgba(148,163,184,0.14); color: #cbd5e1; }
  .m-card-title { font-size: 13.5px; font-weight: 700; color: #f8fafc; word-break: break-word; }
  .m-card-content { font-size: 12px; color: #cbd5e1; white-space: pre-line; word-break: break-word; }

  .wl-pagination { flex-direction: column; align-items: center; text-align: center; padding: 10px 12px; }
  .page-btns { justify-content: center; }
  .page-btn { padding: 6px 9px; font-size: 12px; }

  .form-grid { grid-template-columns: 1fr; }
  .modal-card { padding: 14px 16px; }
}
</style>
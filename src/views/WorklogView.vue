<template>
  <div class="worklog-shell">
    <!-- 頂部列 -->
    <header class="wl-topbar">
      <div class="wl-left">
        <button type="button" class="btn-back" @click="$emit('back-to-portal')">← 返回大廳</button>
        <div>
          <h1 class="wl-title">每日工作日誌管理</h1>
          <div class="wl-sub">
            {{ operatorDisplay }} · 權限：{{ roleLabel }}
          </div>
        </div>
      </div>

      <div class="wl-actions">
        <button type="button" class="btn-primary" @click="openCreateModal">＋ 新增工作日誌</button>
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

    <!-- 同步成功提示條 -->
    <div v-if="toastMsg" class="wl-toast">{{ toastMsg }}</div>

    <!-- 篩選列：動態月份 + 單位 + 姓名下拉複選 + 類別 + 關鍵字 -->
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

    <!-- KPI 摘要（直接統計下方所有資料，不看勾選） -->
    <section class="wl-kpis">
      <div class="kpi-card">
        <span class="kpi-label">累計工時</span>
        <strong class="kpi-val mono cyan">{{ totalHours.toFixed(1) }} hr</strong>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">每月平均工時（÷22）</span>
        <strong class="kpi-val mono">{{ monthlyAvgHours.toFixed(1) }} hr</strong>
      </div>
    </section>

    <!-- 每月例行工作清單（僅呈現本人，不帶年月標題） -->
    <section class="wl-routines" v-if="filteredRoutines.length > 0">
      <div class="routine-head">
        <strong>📌 例行工作清單（{{ filteredRoutines.length }} 項）</strong>
        <span class="muted">僅顯示本人例行工作；修改會以「生效年月」切分新舊版本，刪除僅押上「結束年月」</span>
      </div>
      <div class="routine-grid">
        <div v-for="rt in filteredRoutines" :key="rt.id" class="routine-card">
          <div class="rt-top">
            <span class="cat-badge" :class="`cat-${rt.category}`">{{ rt.category }}</span>
            <span class="rt-emp">{{ rt.name }} ({{ rt.empId }})</span>
            <span class="rt-hrs mono">{{ Number(rt.hours || 0).toFixed(1) }} hr</span>
          </div>
          <div class="rt-title">{{ rt.projectName }}</div>
          <div class="rt-content">{{ rt.content }}</div>
          <div class="rt-meta mono">
            生效：{{ rt.startMonth || '未設' }} ~ {{ rt.endMonth || '持續中' }}
          </div>
          <div class="rt-actions">
            <button type="button" class="btn-rt-edit" @click="openEditRoutineModal(rt)">
              修改
            </button>
            <button type="button" class="btn-rt-del" @click="openDeleteRoutineModal(rt)">
              刪除
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- 日誌列表（當月日誌 + 自動呈現的本人每月例行工作） -->
    <section class="wl-table-wrap">
      <div v-if="errorMsg" class="wl-error">{{ errorMsg }}</div>
      <div v-else-if="isLoading && logs.length === 0 && routines.length === 0" class="wl-empty">正在載入工作日誌...</div>
      <div v-else-if="displayRows.length === 0" class="wl-empty">此月份尚無符合權限的工作日誌紀錄。</div>

      <table v-else class="wl-table">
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
            <th>日期(民國)</th>
            <th>人員</th>
            <th>單位</th>
            <th>類別</th>
            <th>專案/作業名稱</th>
            <th>工作內容</th>
            <th class="num">工時</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in displayRows"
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
                <span class="routine-pill">每月例行</span>
              </template>
              <template v-else>
                {{ row.rocDate }}
              </template>
            </td>
            <td>{{ row.name }} <span class="muted">({{ row.empId }})</span></td>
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
              <label>日期（民國年/月/日）*</label>
              <input v-model.trim="form.rocDate" type="text" placeholder="115/12/28" required />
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
              <label>工時（小時）*</label>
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
              <label class="routine-check">
                <input type="checkbox" v-model="form.saveAsRoutine" />
                <span>設為每月例行工作（只寫入「例行工作」頁籤，以日期所在月份作為開始年月，之後每個月自動顯示）</span>
              </label>
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-ghost" @click="closeModal">取消</button>
            <button type="submit" class="btn-primary" :disabled="isSubmitting">
              {{ isSubmitting ? '寫入中...' : '送出至 SHEET' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 修改例行工作 Modal（舊筆壓上 endMonth，新增新版本） -->
    <div v-if="isEditRoutineOpen" class="modal-backdrop" @click.self="closeEditRoutineModal">
      <div class="modal-card">
        <div class="modal-header">
          <h2>修改例行工作（建立新版本）</h2>
          <button type="button" class="btn-x" @click="closeEditRoutineModal">✕</button>
        </div>

        <form class="modal-form" @submit.prevent="submitEditRoutine">
          <div class="form-grid">
            <div class="field span-2">
              <label class="routine-check">
                <input
                  type="checkbox"
                  v-model="editRoutineForm.applyCurrentMonth"
                  @change="onToggleApplyCurrentMonth"
                />
                <span>
                  當月修改（勾選後 <strong>{{ formatRocMonth(selectedMonth) || '當月' }}</strong> 立即套用新版，舊版截止年月自動押在 <strong>{{ formatRocMonth(getPrevYearMonth_(selectedMonth)) || '上個月' }}</strong>）
                </span>
              </label>
            </div>

            <div class="field span-2">
              <label>新版本生效年月（舊版自動於前一個月截止）*</label>
              <input
                v-model.trim="editRoutineForm.effectiveMonth"
                type="month"
                :disabled="editRoutineForm.applyCurrentMonth"
                required
              />
            </div>

            <div class="field">
              <label>專案類別 *</label>
              <select v-model="editRoutineForm.category" required>
                <option value="P">P（專案）</option>
                <option value="R">R（例行作業）</option>
              </select>
            </div>

            <div class="field">
              <label>工時（小時）*</label>
              <input v-model.number="editRoutineForm.hours" type="number" step="0.5" min="0.5" max="24" required />
            </div>

            <div class="field span-2">
              <label>專案/作業名稱 *</label>
              <input v-model.trim="editRoutineForm.projectName" type="text" required />
            </div>

            <div class="field span-2">
              <label>工作內容 *</label>
              <textarea v-model.trim="editRoutineForm.content" rows="4" required></textarea>
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-ghost" @click="closeEditRoutineModal">取消</button>
            <button type="submit" class="btn-primary" :disabled="isSubmitting">
              {{ isSubmitting ? '更新中...' : '確認修改（切分版本）' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 刪除例行工作 Modal（僅填寫結束年月） -->
    <div v-if="isDeleteRoutineOpen" class="modal-backdrop" @click.self="closeDeleteRoutineModal">
      <div class="modal-card modal-sm">
        <div class="modal-header">
          <h2>結束／刪除例行工作</h2>
          <button type="button" class="btn-x" @click="closeDeleteRoutineModal">✕</button>
        </div>

        <form class="modal-form" @submit.prevent="submitDeleteRoutine">
          <div class="form-grid">
            <div class="field span-2">
              <div class="del-summary">
                將結束：<strong>{{ deleteRoutineTarget?.projectName }}</strong>（{{ deleteRoutineTarget?.name }}）
              </div>
              <label>結束年月（此月份之後不再顯示，歷史資料保留）*</label>
              <input v-model.trim="deleteRoutineEndMonth" type="month" required />
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-ghost" @click="closeDeleteRoutineModal">取消</button>
            <button type="submit" class="btn-danger" :disabled="isSubmitting">
              {{ isSubmitting ? '處理中...' : '確認結束' }}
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
  deleteRoutineWorklog
} from '../services/worklogService.js';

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
const employees = ref([]);
const logs = ref([]);
const routines = ref([]);

// 篩選條件
const selectedDept = ref('ALL');
const selectedEmpIds = ref([]);
const selectedCategory = ref('ALL');
const keyword = ref('');

// 姓名下拉複選狀態
const isEmpDropdownOpen = ref(false);
const empSearch = ref('');
const empDropdownRef = ref(null);

// 列表勾選狀態（預設全部勾選，打勾才匯出）
const checkedIds = ref([]);

// 修改／刪除例行工作 Modal 狀態
const isEditRoutineOpen = ref(false);
const editRoutineForm = ref({
  id: '',
  dept: '',
  applyCurrentMonth: false,
  effectiveMonth: '',
  category: 'R',
  projectName: '',
  content: '',
  hours: 1
});

const isDeleteRoutineOpen = ref(false);
const deleteRoutineTarget = ref(null);
const deleteRoutineEndMonth = ref('');

const viewerEmpId = computed(() => String(props.operator?.employeeId || props.operator?.empId || '').trim().toUpperCase());
const viewerDept = computed(() => String(props.operator?.department || props.operator?.dept || '').trim());
const viewerRole = computed(() => normalizeWorklogRole(props.operator));

const isExecutive = computed(() => viewerRole.value === 'ADMIN');
const isSectionChief = computed(() => viewerRole.value === 'SECTION');

const roleLabel = computed(() => {
  if (isExecutive.value) return '主任/副主任（全館）';
  if (isSectionChief.value) return `課長（${viewerDept.value || '同課'}）`;
  return '一般同仁（僅本人）';
});

const operatorDisplay = computed(() => {
  const n = props.operator?.name || '同仁';
  return viewerEmpId.value ? `${n} (${viewerEmpId.value})` : n;
});

// 只保留合法的 YYYY-MM，避免舊資料汙染下拉選單
const validAvailableMonths = computed(() =>
  (availableMonths.value || []).filter(m => /^\d{4}-\d{2}$/.test(String(m || '')))
);

function showToast_(msg) {
  toastMsg.value = msg;
  clearTimeout(showToast_._timer);
  showToast_._timer = setTimeout(() => {
    toastMsg.value = '';
  }, 2600);
}

function toRocDate_(date = new Date()) {
  const rocYear = date.getFullYear() - 1911;
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${rocYear}/${m}/${d}`;
}

function getNextYearMonth_(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  let y = m ? Number(m[1]) : new Date().getFullYear();
  let mo = m ? Number(m[2]) : new Date().getMonth() + 1;
  mo += 1;
  if (mo > 12) {
    mo = 1;
    y += 1;
  }
  return `${y}-${String(mo).padStart(2, '0')}`;
}

function getPrevYearMonth_(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  let y = Number(m[1]);
  let mo = Number(m[2]) - 1;
  if (mo <= 0) {
    mo = 12;
    y -= 1;
  }
  return `${y}-${String(mo).padStart(2, '0')}`;
}

// 統一顯示為「民國年/月」，例如 115/12
function formatRocMonth(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  return `${Number(m[1]) - 1911}/${m[2]}`;
}

const form = ref({
  rocDate: toRocDate_(),
  department: viewerDept.value,
  category: 'R',
  projectName: '',
  content: '',
  hours: 1,
  saveAsRoutine: false
});

function openCreateModal() {
  form.value = {
    rocDate: toRocDate_(),
    department: viewerDept.value,
    category: 'R',
    projectName: '',
    content: '',
    hours: 1,
    saveAsRoutine: false
  };
  isModalOpen.value = true;
}

function closeModal() {
  isModalOpen.value = false;
}

function openEditRoutineModal(rt) {
  editRoutineForm.value = {
    id: rt.id,
    dept: rt.dept || viewerDept.value,
    applyCurrentMonth: false,
    effectiveMonth: getNextYearMonth_(selectedMonth.value),
    category: rt.category || 'R',
    projectName: rt.projectName || '',
    content: rt.content || '',
    hours: Number(rt.hours) || 1
  };
  isEditRoutineOpen.value = true;
}

function onToggleApplyCurrentMonth() {
  if (editRoutineForm.value.applyCurrentMonth) {
    editRoutineForm.value.effectiveMonth =
      selectedMonth.value || new Date().toISOString().slice(0, 7);
  } else {
    editRoutineForm.value.effectiveMonth = getNextYearMonth_(selectedMonth.value);
  }
}

function closeEditRoutineModal() {
  isEditRoutineOpen.value = false;
}

async function submitEditRoutine() {
  isSubmitting.value = true;
  errorMsg.value = '';
  try {
    const targetEffectiveMonth = editRoutineForm.value.applyCurrentMonth
      ? (selectedMonth.value || editRoutineForm.value.effectiveMonth)
      : editRoutineForm.value.effectiveMonth;

    const res = await updateRoutineWorklog({
      id: editRoutineForm.value.id,
      dept: editRoutineForm.value.dept,
      effectiveMonth: targetEffectiveMonth,
      category: editRoutineForm.value.category,
      projectName: editRoutineForm.value.projectName,
      content: editRoutineForm.value.content,
      hours: editRoutineForm.value.hours
    });

    const nextMonth = res?.startMonth || targetEffectiveMonth;
    closeEditRoutineModal();
    await new Promise(r => setTimeout(r, 300));
    await loadDashboard(true, nextMonth);
    showToast_(`已建立新版本（生效：${formatRocMonth(nextMonth)}，舊版截止：${formatRocMonth(getPrevYearMonth_(nextMonth))}）`);
  } catch (err) {
    errorMsg.value = err.message || '修改例行工作失敗';
  } finally {
    isSubmitting.value = false;
  }
}

function openDeleteRoutineModal(rt) {
  deleteRoutineTarget.value = rt;
  deleteRoutineEndMonth.value = selectedMonth.value || new Date().toISOString().slice(0, 7);
  isDeleteRoutineOpen.value = true;
}

function closeDeleteRoutineModal() {
  isDeleteRoutineOpen.value = false;
  deleteRoutineTarget.value = null;
}

async function submitDeleteRoutine() {
  if (!deleteRoutineTarget.value) return;
  isSubmitting.value = true;
  errorMsg.value = '';
  try {
    const res = await deleteRoutineWorklog({
      id: deleteRoutineTarget.value.id,
      endMonth: deleteRoutineEndMonth.value
    });
    const endYm = res?.endMonth || deleteRoutineEndMonth.value;
    closeDeleteRoutineModal();
    await new Promise(r => setTimeout(r, 300));
    await loadDashboard(true, endYm);
    showToast_(`已設定結束年月（${formatRocMonth(endYm)}）`);
  } catch (err) {
    errorMsg.value = err.message || '刪除例行工作失敗';
  } finally {
    isSubmitting.value = false;
  }
}

// 可選單位清單（依權限）
const visibleDepartments = computed(() => {
  const set = new Set();
  employees.value.forEach(e => {
    const d = String(e.dept || '').trim();
    if (d) set.add(d);
  });
  logs.value.forEach(r => {
    const d = String(r.dept || '').trim();
    if (d) set.add(d);
  });
  if (viewerDept.value) set.add(viewerDept.value);

  let list = Array.from(set);
  if (!isExecutive.value) {
    list = list.filter(d => d === viewerDept.value);
  }
  return list.sort((a, b) => a.localeCompare(b, 'zh-Hant'));
});

// 依權限與單位篩選動態呈現可選人員清單
const visibleEmployees = computed(() => {
  const baseMap = new Map();
  employees.value.forEach(e => {
    const id = String(e.empId || '').trim().toUpperCase();
    if (!id) return;
    baseMap.set(id, { empId: id, name: e.name || id, dept: e.dept || '' });
  });

  logs.value.forEach(r => {
    const id = String(r.empId || '').trim().toUpperCase();
    if (id && !baseMap.has(id)) {
      baseMap.set(id, { empId: id, name: r.name || id, dept: r.dept || '' });
    }
  });

  let list = Array.from(baseMap.values());
  if (isExecutive.value) {
    // 全館
  } else if (isSectionChief.value) {
    list = list.filter(e => e.dept === viewerDept.value);
  } else {
    list = list.filter(e => e.empId === viewerEmpId.value);
  }

  if (selectedDept.value !== 'ALL') {
    list = list.filter(e => e.dept === selectedDept.value);
  }

  return list.sort((a, b) => a.empId.localeCompare(b.empId));
});

const filteredDropdownEmployees = computed(() => {
  const q = empSearch.value.toLowerCase();
  if (!q) return visibleEmployees.value;
  return visibleEmployees.value.filter(e =>
    `${e.name} ${e.empId} ${e.dept || ''}`.toLowerCase().includes(q)
  );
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

function selectAllVisibleEmployees() {
  selectedEmpIds.value = filteredDropdownEmployees.value.map(e => e.empId);
}

function clearSelectedEmployees() {
  selectedEmpIds.value = [];
}

// 例行工作嚴格只看本人（即使課長、主任、副主任也不看他人）
const filteredRoutines = computed(() => {
  return routines.value.filter(rt => {
    const rtEmpId = String(rt.empId || '').trim().toUpperCase();
    if (!viewerEmpId.value || rtEmpId !== viewerEmpId.value) {
      return false;
    }
    if (selectedDept.value !== 'ALL' && rt.dept !== selectedDept.value) {
      return false;
    }
    if (selectedCategory.value !== 'ALL' && rt.category !== selectedCategory.value) {
      return false;
    }
    if (keyword.value) {
      const q = keyword.value.toLowerCase();
      const hay = `${rt.projectName} ${rt.content} ${rt.name}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

const filteredLogs = computed(() => {
  return logs.value.filter(r => {
    const rowEmpId = String(r.empId || '').trim().toUpperCase();
    if (!isExecutive.value) {
      if (isSectionChief.value) {
        if (r.dept !== viewerDept.value) return false;
      } else if (rowEmpId !== viewerEmpId.value) {
        return false;
      }
    }
    if (selectedDept.value !== 'ALL' && r.dept !== selectedDept.value) {
      return false;
    }
    if (selectedEmpIds.value.length > 0 && !selectedEmpIds.value.includes(rowEmpId)) {
      return false;
    }
    if (selectedCategory.value !== 'ALL' && r.category !== selectedCategory.value) {
      return false;
    }
    if (keyword.value) {
      const q = keyword.value.toLowerCase();
      const hay = `${r.projectName} ${r.content} ${r.name}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

// 將本人例行工作轉為當月虛擬列（若該月已有同員工 + 同專案名稱的紀錄，自動去重不重複顯示）
const routineVirtualRows = computed(() => {
  if (!selectedMonth.value) return [];
  const existingKeys = new Set(
    filteredLogs.value.map(r => `${String(r.empId || '').trim().toUpperCase()}__${String(r.projectName || '').trim()}`)
  );

  return filteredRoutines.value
    .filter(rt => {
      const key = `${String(rt.empId || '').trim().toUpperCase()}__${String(rt.projectName || '').trim()}`;
      return !existingKeys.has(key);
    })
    .map(rt => ({
      id: `RT-VIRT-${selectedMonth.value}-${rt.id}`,
      rocDate: '每月例行',
      empId: rt.empId,
      name: rt.name,
      dept: rt.dept,
      category: rt.category,
      projectName: rt.projectName,
      content: rt.content,
      hours: Number(rt.hours) || 0,
      isRoutineVirtual: true
    }));
});

// 下方表格實際呈現列：當月日誌 + 自動帶出的本人每月例行工作
const displayRows = computed(() => {
  return [...filteredLogs.value, ...routineVirtualRows.value];
});

// 篩選結果變更時，預設將目前顯示的資料全數勾選
watch(
  displayRows,
  (rows) => {
    checkedIds.value = rows.map(r => r.id);
  },
  { immediate: true }
);

const checkedIdSet = computed(() => new Set(checkedIds.value));
const checkedLogs = computed(() => displayRows.value.filter(r => checkedIdSet.value.has(r.id)));

const isAllFilteredChecked = computed(() => {
  if (displayRows.value.length === 0) return false;
  return displayRows.value.every(r => checkedIdSet.value.has(r.id));
});

function isRowChecked(id) {
  return checkedIdSet.value.has(id);
}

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

// KPI：直接統計下方所有資料（不看勾選）
const totalHours = computed(() => displayRows.value.reduce((s, r) => s + (Number(r.hours) || 0), 0));
const monthlyAvgHours = computed(() => totalHours.value / 22);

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

    employees.value = Array.isArray(data.employees) ? data.employees : [];
    logs.value = Array.isArray(data.logs) ? data.logs : [];
    routines.value = Array.isArray(data.routines) ? data.routines : [];

    // 若原本勾選的姓名不在目前權限清單內，清掉避免誤過濾
    const allowedSet = new Set(visibleEmployees.value.map(e => e.empId));
    selectedEmpIds.value = selectedEmpIds.value.filter(id => allowedSet.has(id));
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
    await createWorklogRecord({
      operator: props.operator,
      record: form.value
    });
    closeModal();
    await new Promise(r => setTimeout(r, 300));
    await loadDashboard(true);
    showToast_(form.value.saveAsRoutine ? '已新增每月例行工作' : '已新增工作日誌');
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
      <td>${escapeHtml_(r.name)} (${escapeHtml_(r.empId)})</td>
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
      <div class="meta">對象：${escapeHtml_(scopeLabel)} | 月份：${formatRocMonth(selectedMonth.value)} | 勾選筆數：${rows.length} | 總工時：${sumHours} hr</div>
      <table><thead><tr><th>日期</th><th>人員</th><th>單位</th><th>類別</th><th>專案/作業名稱</th><th>工作內容</th><th>工時</th></tr></thead><tbody>${htmlRows}</tbody></table>
      <script>window.onload=()=>window.print();<\/script>
    </body></html>
  `);
  win.document.close();
}

function exportCheckedCsv() {
  const rows = checkedLogs.value;
  if (!rows.length) return;
  const headers = ['日期(民國)', '員工編號', '姓名', '單位', '類別', '專案/作業名稱', '工作內容', '工時'];
  const lines = [
    headers.join(','),
    ...rows.map(r => [
      r.rocDate, r.empId, r.name, r.dept, r.category,
      r.projectName, r.content, r.hours
    ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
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
.btn-danger { background: rgba(239,68,68,0.2); border: 1px solid rgba(248,113,113,0.55); color: #fecaca; padding: 8px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 800; cursor: pointer; }
.btn-export { background: rgba(16,185,129,0.18); border: 1px solid rgba(52,211,153,0.5); color: #6ee7b7; padding: 8px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 800; cursor: pointer; }
.btn-primary:disabled, .btn-danger:disabled, .btn-export:disabled, .btn-ghost:disabled { opacity: 0.45; cursor: not-allowed; }

.wl-filters { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; background: rgba(15,23,42,0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 12px 14px; }
.filter-item { display: flex; flex-direction: column; gap: 4px; min-width: 150px; }
.filter-item.grow { flex: 1; min-width: 180px; }
.filter-item label { font-size: 11px; color: #94a3b8; font-weight: 700; }
.filter-item select, .filter-item input { background: #070d19; border: 1px solid rgba(148,163,184,0.28); color: #f8fafc; padding: 7px 10px; border-radius: 8px; font-size: 13px; }

/* 姓名下拉複選 */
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

/* 每月例行工作清單 */
.wl-routines { background: rgba(15,23,42,0.78); border: 1px solid rgba(56,189,248,0.22); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
.routine-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 13px; color: #e2e8f0; }
.routine-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
.routine-card { background: rgba(7,13,25,0.8); border: 1px solid rgba(148,163,184,0.2); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
.rt-top { display: flex; align-items: center; gap: 6px; font-size: 11.5px; }
.rt-emp { color: #94a3b8; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rt-hrs { color: #38bdf8; font-weight: 800; }
.rt-title { font-size: 13px; font-weight: 700; color: #f8fafc; }
.rt-content { font-size: 12px; color: #cbd5e1; white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; flex: 1; }
.rt-meta { font-size: 11px; color: #64748b; }
.rt-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 4px; }
.btn-rt-edit { background: rgba(14,165,233,0.16); border: 1px solid rgba(56,189,248,0.4); color: #7dd3fc; font-size: 11.5px; font-weight: 700; padding: 5px 8px; border-radius: 7px; cursor: pointer; }
.btn-rt-edit:hover { background: #0ea5e9; color: #070d19; }
.btn-rt-del { background: rgba(239,68,68,0.14); border: 1px solid rgba(248,113,113,0.4); color: #fca5a5; font-size: 11.5px; font-weight: 700; padding: 5px 8px; border-radius: 7px; cursor: pointer; }
.btn-rt-del:hover { background: #ef4444; color: #ffffff; }

.wl-table-wrap { background: rgba(15,23,42,0.85); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; overflow-x: auto; }
.wl-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.wl-table th, .wl-table td { padding: 10px 12px; border-bottom: 1px solid rgba(255,255,255,0.06); text-align: left; vertical-align: top; }
.wl-table th { font-size: 11.5px; color: #94a3b8; background: rgba(7,13,25,0.65); white-space: nowrap; }
.check-col { width: 40px; text-align: center !important; }
.check-col input { cursor: pointer; }
.row-unchecked { opacity: 0.48; }
.row-routine { background: rgba(14,165,233,0.06); }
.routine-pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 800; background: rgba(14,165,233,0.2); color: #7dd3fc; border: 1px solid rgba(56,189,248,0.35); white-space: nowrap; }
.wl-table td.num, .wl-table th.num { text-align: right; white-space: nowrap; }
.content-cell { max-width: 360px; white-space: pre-line; color: #cbd5e1; }
.muted { color: #64748b; font-size: 11.5px; }
.strong { font-weight: 700; color: #f8fafc; }
.cat-badge { font-family: ui-monospace, monospace; font-weight: 800; padding: 2px 7px; border-radius: 6px; font-size: 11.5px; }
.cat-P { background: rgba(192,132,252,0.2); color: #e9d5ff; }
.cat-R { background: rgba(56,189,248,0.2); color: #bae6fd; }
.wl-empty, .wl-error { padding: 32px; text-align: center; color: #94a3b8; }
.wl-error { color: #fca5a5; }

.modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.68); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 999; }
.modal-card { width: 100%; max-width: 640px; background: #0f172a; border: 1px solid rgba(56,189,248,0.35); border-radius: 16px; padding: 18px 20px; }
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
.del-summary { font-size: 13px; color: #cbd5e1; padding: 8px 10px; border-radius: 8px; background: rgba(239,68,68,0.1); border: 1px solid rgba(248,113,113,0.3); margin-bottom: 6px; }
.routine-check { display: inline-flex !important; flex-direction: row !important; align-items: center; gap: 8px; font-size: 12.5px; color: #7dd3fc !important; cursor: pointer; padding: 8px 10px; border-radius: 8px; background: rgba(14,165,233,0.1); border: 1px solid rgba(56,189,248,0.3); }
.routine-check input { width: 15px; height: 15px; margin: 0; cursor: pointer; }
.modal-footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

@media (max-width: 768px) {
  .wl-kpis, .form-grid { grid-template-columns: 1fr; }
  .multi-person-box { max-width: none; flex: 1 1 100%; }
}
</style>
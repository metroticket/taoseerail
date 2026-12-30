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

    <!-- 清單 / 儀表板 切換列 -->
    <section class="wl-view-switcher">
      <div class="switcher-tabs" role="tablist" aria-label="檢視模式切換">
        <button
          type="button"
          role="tab"
          class="tab-btn"
          :class="{ active: activeView === 'list' }"
          :aria-selected="activeView === 'list'"
          @click="activeView = 'list'"
        >
          📋 清單檢視（{{ displayRows.length }}）
        </button>
        <button
          type="button"
          role="tab"
          class="tab-btn"
          :class="{ active: activeView === 'dashboard' }"
          :aria-selected="activeView === 'dashboard'"
          @click="activeView = 'dashboard'"
        >
          📊 儀表板
        </button>
      </div>
      <span class="switcher-hint muted">
        {{ activeView === 'list' ? '目前顯示明細與分頁清單' : '依目前篩選條件即時統計（' + formatRocMonth(selectedMonth) + '）' }}
      </span>
    </section>

    <!-- 儀表板檢視 -->
    <section v-if="activeView === 'dashboard'" class="wl-dashboard">
      <div v-if="displayRows.length === 0" class="wl-empty panel-card">
        此篩選條件下尚無資料可供統計。
      </div>

      <template v-else>
        <!-- 4 格補充摘要（含圓環/進度視覺化） -->
        <div class="dash-stats-grid">
          <div class="dash-stat-card">
            <div class="stat-row">
              <div>
                <span class="stat-label">單次 / 例行筆數</span>
                <strong class="stat-val mono">{{ singleLogCount }} <small>/ {{ routineRowCount }}</small></strong>
                <span class="stat-sub">共 {{ displayRows.length }} 筆紀錄</span>
              </div>
              <svg class="mini-ring" viewBox="0 0 44 44">
                <circle cx="22" cy="22" r="17" class="ring-bg" />
                <circle
                  cx="22" cy="22" r="17"
                  class="ring-emerald"
                  :stroke-dasharray="ringDash(singleRatio)"
                  transform="rotate(-90 22 22)"
                />
              </svg>
            </div>
          </div>

          <div class="dash-stat-card">
            <div class="stat-row">
              <div>
                <span class="stat-label">P 專案 / R 例行工時</span>
                <strong class="stat-val mono">
                  <span class="purple">{{ categoryHours.P.toFixed(1) }}</span>
                  <small> / </small>
                  <span class="cyan">{{ categoryHours.R.toFixed(1) }}</span>
                </strong>
                <span class="stat-sub">P {{ categoryRatio.P }}% · R {{ categoryRatio.R }}%</span>
              </div>
              <svg class="mini-ring" viewBox="0 0 44 44">
                <circle cx="22" cy="22" r="17" class="ring-purple-bg" />
                <circle
                  cx="22" cy="22" r="17"
                  class="ring-cyan"
                  :stroke-dasharray="ringDash(categoryRatio.R)"
                  transform="rotate(-90 22 22)"
                />
              </svg>
            </div>
          </div>

          <div class="dash-stat-card">
            <div class="stat-row">
              <div>
                <span class="stat-label">請假代理工時</span>
                <strong class="stat-val mono amber">{{ proxySummary.hours.toFixed(1) }} hr</strong>
                <span class="stat-sub">{{ proxySummary.count }} 筆代理紀錄（{{ proxyRatio }}%）</span>
              </div>
              <svg class="mini-ring" viewBox="0 0 44 44">
                <circle cx="22" cy="22" r="17" class="ring-bg" />
                <circle
                  cx="22" cy="22" r="17"
                  class="ring-amber"
                  :stroke-dasharray="ringDash(proxyRatio)"
                  transform="rotate(-90 22 22)"
                />
              </svg>
            </div>
          </div>

          <div class="dash-stat-card">
            <div class="stat-row">
              <div>
                <span class="stat-label">工時基準（{{ standardBenchmarkHours }} hr/人）</span>
                <strong class="stat-val mono emerald">{{ benchmarkRatio }}%</strong>
                <span class="stat-sub">{{ benchmarkScopeLabel }}</span>
              </div>
              <svg class="mini-ring" viewBox="0 0 44 44">
                <circle cx="22" cy="22" r="17" class="ring-bg" />
                <circle
                  cx="22" cy="22" r="17"
                  class="ring-emerald"
                  :stroke-dasharray="ringDash(Math.min(100, benchmarkRatio))"
                  transform="rotate(-90 22 22)"
                />
              </svg>
            </div>
          </div>
        </div>

        <div class="dash-panels">
          <!-- 工時結構拆解（放大雙圓環 + 頻率膠囊） -->
          <div class="panel-card">
            <div class="panel-head">
              <h3>工時結構拆解</h3>
              <span class="pill-total mono">{{ totalHours.toFixed(1) }} hr</span>
            </div>

            <div class="donut-pair">
              <div class="donut-box">
                <div class="donut-visual">
                  <svg class="donut-svg" viewBox="0 0 144 144">
                    <circle cx="72" cy="72" r="54" class="donut-track" />
                    <circle
                      cx="72" cy="72" r="54"
                      class="donut-seg-purple"
                      :stroke-dasharray="donutDash(categoryRatio.P, 54)"
                      transform="rotate(-90 72 72)"
                    />
                    <circle
                      cx="72" cy="72" r="54"
                      class="donut-seg-cyan"
                      :stroke-dasharray="donutDash(categoryRatio.R, 54)"
                      :stroke-dashoffset="-donutLen(categoryRatio.P, 54)"
                      transform="rotate(-90 72 72)"
                    />
                  </svg>
                  <div class="donut-center">
                    <strong class="mono">{{ categoryRatio.R }}%</strong>
                    <span>例行 R</span>
                  </div>
                </div>
                <div class="donut-legend">
                  <div class="legend-item">
                    <span><i class="dot dot-purple"></i>P 專案</span>
                    <strong class="mono">{{ categoryHours.P.toFixed(1) }}h ({{ categoryRatio.P }}%)</strong>
                  </div>
                  <div class="legend-item">
                    <span><i class="dot dot-cyan"></i>R 例行</span>
                    <strong class="mono">{{ categoryHours.R.toFixed(1) }}h ({{ categoryRatio.R }}%)</strong>
                  </div>
                </div>
              </div>

              <div class="donut-box">
                <div class="donut-visual">
                  <svg class="donut-svg" viewBox="0 0 144 144">
                    <circle cx="72" cy="72" r="54" class="donut-track" />
                    <circle
                      cx="72" cy="72" r="54"
                      class="donut-seg-emerald"
                      :stroke-dasharray="donutDash(sourceRatio.single, 54)"
                      transform="rotate(-90 72 72)"
                    />
                    <circle
                      cx="72" cy="72" r="54"
                      class="donut-seg-blue"
                      :stroke-dasharray="donutDash(sourceRatio.routine, 54)"
                      :stroke-dashoffset="-donutLen(sourceRatio.single, 54)"
                      transform="rotate(-90 72 72)"
                    />
                  </svg>
                  <div class="donut-center">
                    <strong class="mono">{{ sourceRatio.single }}%</strong>
                    <span>單次</span>
                  </div>
                </div>
                <div class="donut-legend">
                  <div class="legend-item">
                    <span><i class="dot dot-emerald"></i>單次日誌</span>
                    <strong class="mono">{{ sourceHours.single.toFixed(1) }}h ({{ sourceRatio.single }}%)</strong>
                  </div>
                  <div class="legend-item">
                    <span><i class="dot dot-blue"></i>例行換算</span>
                    <strong class="mono">{{ sourceHours.routine.toFixed(1) }}h ({{ sourceRatio.routine }}%)</strong>
                  </div>
                </div>
              </div>
            </div>

            <div class="freq-chips">
              <div class="freq-chip" v-for="item in frequencyBreakdown" :key="item.label">
                <span class="freq-badge" :class="item.cls">{{ item.label }}</span>
                <strong class="mono">{{ item.hours.toFixed(1) }} hr</strong>
                <small class="muted">({{ item.count }})</small>
              </div>
            </div>
          </div>

          <!-- 人員工時排行 -->
          <div class="panel-card">
            <div class="panel-head">
              <h3>人員工時排行</h3>
              <span class="pill-total mono">{{ personStats.length }} 人</span>
            </div>
            <div class="bar-list no-scroll">
              <div v-for="(p, idx) in personStats" :key="p.empId" class="bar-item">
                <div class="bar-meta">
                  <span class="bar-name">
                    <span class="rank-badge">#{{ idx + 1 }}</span>
                    {{ p.name }} <small class="muted">({{ p.empId }})</small>
                  </span>
                  <span class="mono bar-val">{{ p.hours.toFixed(1) }} hr · {{ p.count }} 筆</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill cyan-fill" :style="{ width: p.pct + '%' }"></div>
                </div>
              </div>
            </div>
          </div>

          <!-- 單位工時分佈 -->
          <div class="panel-card">
            <div class="panel-head">
              <h3>單位工時分佈</h3>
              <span class="pill-total mono">{{ deptStats.length }} 單位</span>
            </div>
            <div class="bar-list no-scroll">
              <div v-for="d in deptStats" :key="d.dept" class="bar-item">
                <div class="bar-meta">
                  <span class="bar-name">{{ d.dept }} <small class="muted">({{ d.people }} 人)</small></span>
                  <span class="mono bar-val">{{ d.hours.toFixed(1) }} hr · {{ d.pct }}%</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill emerald-fill" :style="{ width: d.pct + '%' }"></div>
                </div>
              </div>
            </div>
          </div>

          <!-- 單次日誌日期走勢（無滑桿、自適應柱寬） -->
          <div class="panel-card">
            <div class="panel-head">
              <h3>單次日誌日期走勢</h3>
              <span class="muted">不含例行換算列</span>
            </div>
            <div v-if="dailyStats.length === 0" class="dash-empty-sub">本月尚無單次日誌日期紀錄</div>
            <div v-else class="trend-stage">
              <div class="trend-gridlines" aria-hidden="true">
                <span></span><span></span><span></span>
              </div>
              <div class="trend-chart no-scroll">
                <div v-for="day in dailyStats" :key="day.date" class="trend-col">
                  <span class="trend-val mono">{{ day.hours.toFixed(1) }}h</span>
                  <div class="trend-track">
                    <div class="trend-bar" :style="{ height: day.heightPct + '%' }"></div>
                  </div>
                  <span class="trend-date mono">{{ day.date.slice(4) }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </section>

    <!-- 日誌列表 -->
    <section v-else class="wl-table-wrap">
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
              <th class="edit-col">操作</th>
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
              <td class="edit-col">
                <button
                  v-if="canEditSingleLog_(row)"
                  type="button"
                  class="btn-row-edit"
                  @click="openEditLogModal(row)"
                >
                  編輯
                </button>
                <span v-else class="muted">—</span>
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
                <button
                  v-if="canEditSingleLog_(row)"
                  type="button"
                  class="btn-row-edit"
                  @click="openEditLogModal(row)"
                >
                  編輯
                </button>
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

    <!-- 編輯單次工作日誌 Modal（可修改或開啟刪除確認彈窗） -->
    <div v-if="isEditLogOpen" class="modal-backdrop" @click.self="closeEditLogModal">
      <div class="modal-card">
        <div class="modal-header">
          <h2>編輯工作日誌</h2>
          <button type="button" class="btn-x" @click="closeEditLogModal">✕</button>
        </div>

        <form class="modal-form" @submit.prevent="submitUpdateLog">
          <div class="form-grid">
            <div class="field">
              <label>日期（民國年/月/日）*</label>
              <input v-model.trim="editLogForm.rocDate" type="text" placeholder="115/12/29" required />
            </div>

            <div class="field">
              <label>單位 *</label>
              <input v-model.trim="editLogForm.department" type="text" :readonly="!isExecutive" required />
            </div>

            <div class="field">
              <label>專案類別 *</label>
              <select v-model="editLogForm.category" required>
                <option value="P">P（專案）</option>
                <option value="R">R（例行作業）</option>
              </select>
            </div>

            <div class="field">
              <label>工時（小時）*</label>
              <input v-model.number="editLogForm.hours" type="number" step="0.5" min="0.5" max="24" required />
            </div>

            <div class="field span-2">
              <label>專案/作業名稱 *</label>
              <input v-model.trim="editLogForm.projectName" type="text" required />
            </div>

            <div class="field span-2">
              <label>工作內容 *</label>
              <textarea v-model.trim="editLogForm.content" rows="4" required></textarea>
            </div>

            <div class="field span-2">
              <label class="proxy-check">
                <input type="checkbox" v-model="editLogForm.isLeaveProxy" />
                <span>請假代理（勾選後標記此項工作為代理請假同仁處理）</span>
              </label>
            </div>
          </div>

          <div class="modal-footer modal-footer-split">
            <button
              type="button"
              class="btn-danger"
              :disabled="isSubmitting"
              @click="openDeleteLogModal"
            >
              刪除這筆
            </button>
            <div class="modal-footer-right">
              <button type="button" class="btn-ghost" @click="closeEditLogModal">取消</button>
              <button type="submit" class="btn-primary" :disabled="isSubmitting">
                {{ isSubmitting ? '儲存中...' : '儲存修改' }}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>

    <!-- 刪除單次工作日誌確認彈窗 -->
    <div v-if="isDeleteLogOpen" class="modal-backdrop modal-top" @click.self="closeDeleteLogModal">
      <div class="modal-card modal-sm">
        <div class="modal-header">
          <h2>刪除工作日誌</h2>
          <button type="button" class="btn-x" @click="closeDeleteLogModal">✕</button>
        </div>

        <form class="modal-form" @submit.prevent="submitDeleteLog">
          <div class="form-grid">
            <div class="field span-2">
              <div class="del-summary">
                確定要<strong>刪除</strong>：<strong>{{ editLogForm.projectName || editLogForm.id }}</strong>（{{ editLogForm.rocDate }}）？
                <div class="del-sub">刪除後將直接從「工作日誌」試算表移除，且無法復原。</div>
              </div>
            </div>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-ghost" @click="closeDeleteLogModal">取消</button>
            <button type="submit" class="btn-danger" :disabled="isSubmitting">
              {{ isSubmitting ? '刪除中...' : '確認刪除' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 修改例行工作 Modal -->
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

    <!-- 結束例行工作 Modal -->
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

    <!-- 刪除例行工作 Modal -->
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
  updateWorklogRecord,
  deleteWorklogRecord,
  updateRoutineWorklog,
  deleteRoutineWorklog,
  hardDeleteRoutineWorklog
} from '../services/worklogService.js';

const PAGE_SIZE = 10;
const CIRCUMFERENCE_MINI = 2 * Math.PI * 17;

const props = defineProps({
  operator: { type: Object, default: () => ({}) }
});
defineEmits(['back-to-portal']);

const isLoading = ref(false);
const isSubmitting = ref(false);
const errorMsg = ref('');
const toastMsg = ref('');
const isModalOpen = ref(false);
const activeView = ref('list');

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

const isEditLogOpen = ref(false);
const isDeleteLogOpen = ref(false);
const editLogForm = ref({
  id: '',
  rocDate: '',
  department: '',
  category: 'R',
  projectName: '',
  content: '',
  hours: 1,
  isLeaveProxy: false
});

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

function canEditSingleLog_(row) {
  if (!row || row.isRoutineVirtual) return false;
  const rowEmpId = String(row.empId || '').trim().toUpperCase();
  return Boolean(viewerEmpId.value && rowEmpId === viewerEmpId.value);
}

function openEditLogModal(row) {
  if (!canEditSingleLog_(row)) return;
  editLogForm.value = {
    id: row.id,
    rocDate: row.rocDate || toRocDate_(),
    department: row.dept || viewerDept.value,
    category: row.category || 'R',
    projectName: row.projectName || '',
    content: row.content || '',
    hours: Number(row.hours) || 1,
    isLeaveProxy: isLeaveProxyRow(row)
  };
  isEditLogOpen.value = true;
}

function closeEditLogModal() {
  isEditLogOpen.value = false;
  isDeleteLogOpen.value = false;
}

function openDeleteLogModal() {
  if (!editLogForm.value.id) return;
  isDeleteLogOpen.value = true;
}

function closeDeleteLogModal() {
  isDeleteLogOpen.value = false;
}

async function submitUpdateLog() {
  if (!editLogForm.value.id) return;
  isSubmitting.value = true;
  errorMsg.value = '';
  try {
    const isoDate = rocDateToIso_(editLogForm.value.rocDate);
    await updateWorklogRecord({
      operator: props.operator,
      id: editLogForm.value.id,
      record: {
        ...editLogForm.value,
        remark: editLogForm.value.isLeaveProxy ? '請假代理' : ''
      }
    });
    closeEditLogModal();
    await new Promise(r => setTimeout(r, 300));
    await loadDashboard(true, isoDate ? isoDate.slice(0, 7) : '');
    showToast_('已更新工作日誌');
  } catch (err) {
    errorMsg.value = err.message || '更新工作日誌失敗';
  } finally {
    isSubmitting.value = false;
  }
}

async function submitDeleteLog() {
  if (!editLogForm.value.id) return;
  isSubmitting.value = true;
  errorMsg.value = '';
  try {
    await deleteWorklogRecord({
      operator: props.operator,
      id: editLogForm.value.id
    });
    closeEditLogModal();
    await new Promise(r => setTimeout(r, 300));
    await loadDashboard(true);
    showToast_('已刪除工作日誌');
  } catch (err) {
    errorMsg.value = err.message || '刪除工作日誌失敗';
  } finally {
    isSubmitting.value = false;
  }
}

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

// ==================== 儀表板統計與 SVG 輔助 ====================
function ringDash(pct) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const len = (clamped / 100) * CIRCUMFERENCE_MINI;
  return `${len.toFixed(1)} ${CIRCUMFERENCE_MINI.toFixed(1)}`;
}

function donutLen(pct, r = 54) {
  const c = 2 * Math.PI * r;
  return (Math.max(0, Math.min(100, Number(pct) || 0)) / 100) * c;
}

function donutDash(pct, r = 54) {
  const c = 2 * Math.PI * r;
  const len = donutLen(pct, r);
  return `${len.toFixed(1)} ${c.toFixed(1)}`;
}

const singleLogCount = computed(() => displayRows.value.filter(r => !r.isRoutineVirtual).length);
const routineRowCount = computed(() => displayRows.value.filter(r => r.isRoutineVirtual).length);

const singleRatio = computed(() => {
  const total = singleLogCount.value + routineRowCount.value;
  if (!total) return 0;
  return Math.round((singleLogCount.value / total) * 100);
});

const categoryHours = computed(() => {
  const acc = { P: 0, R: 0 };
  displayRows.value.forEach(r => {
    const h = Number(r.hours) || 0;
    if (r.category === 'P') acc.P += h;
    else acc.R += h;
  });
  return acc;
});

const categoryRatio = computed(() => {
  const sum = categoryHours.value.P + categoryHours.value.R;
  if (!sum) return { P: 0, R: 0 };
  const p = Math.round((categoryHours.value.P / sum) * 100);
  return { P: p, R: 100 - p };
});

const sourceHours = computed(() => {
  let single = 0;
  let routine = 0;
  displayRows.value.forEach(r => {
    const h = Number(r.hours) || 0;
    if (r.isRoutineVirtual) routine += h;
    else single += h;
  });
  return { single, routine };
});

const sourceRatio = computed(() => {
  const sum = sourceHours.value.single + sourceHours.value.routine;
  if (!sum) return { single: 0, routine: 0 };
  const s = Math.round((sourceHours.value.single / sum) * 100);
  return { single: s, routine: 100 - s };
});

const proxySummary = computed(() => {
  let count = 0;
  let hours = 0;
  displayRows.value.forEach(r => {
    if (isLeaveProxyRow(r)) {
      count++;
      hours += Number(r.hours) || 0;
    }
  });
  return { count, hours };
});

const proxyRatio = computed(() => {
  if (!totalHours.value) return 0;
  return Math.min(100, Math.round((proxySummary.value.hours / totalHours.value) * 100));
});

const standardBenchmarkHours = computed(() => (Number(monthWorkdays.value) || 22) * 8);

const personStats = computed(() => {
  const map = new Map();
  displayRows.value.forEach(r => {
    const id = String(r.empId || '').trim().toUpperCase();
    if (!map.has(id)) {
      map.set(id, { empId: id, name: r.name || id, dept: r.dept || '', hours: 0, count: 0 });
    }
    const item = map.get(id);
    item.hours += Number(r.hours) || 0;
    item.count++;
  });
  const arr = Array.from(map.values()).sort((a, b) => b.hours - a.hours);
  const maxH = arr[0]?.hours || 1;
  return arr.map(item => ({ ...item, pct: Math.round((item.hours / maxH) * 100) }));
});

const benchmarkScopeLabel = computed(() => {
  const n = personStats.value.length;
  if (n <= 1) return '單人對照';
  return `已選 ${n} 人彙整（基準 ${(n * standardBenchmarkHours.value).toFixed(0)} hr）`;
});

const benchmarkRatio = computed(() => {
  const n = Math.max(1, personStats.value.length);
  const denom = n * standardBenchmarkHours.value;
  if (!denom) return 0;
  return Math.round((totalHours.value / denom) * 100);
});

const deptStats = computed(() => {
  const map = new Map();
  displayRows.value.forEach(r => {
    const dept = String(r.dept || '未分類').trim();
    if (!map.has(dept)) {
      map.set(dept, { dept, hours: 0, peopleSet: new Set() });
    }
    const item = map.get(dept);
    item.hours += Number(r.hours) || 0;
    if (r.empId) item.peopleSet.add(r.empId);
  });
  const total = totalHours.value || 1;
  return Array.from(map.values())
    .map(item => ({
      dept: item.dept,
      hours: item.hours,
      people: item.peopleSet.size,
      pct: Math.round((item.hours / total) * 100)
    }))
    .sort((a, b) => b.hours - a.hours);
});

const frequencyBreakdown = computed(() => {
  const buckets = [
    { key: '日', label: '例行作業-日', cls: 'freq-DAILY', hours: 0, count: 0 },
    { key: '週', label: '例行作業-週', cls: 'freq-WEEKLY', hours: 0, count: 0 },
    { key: '月', label: '例行作業-月', cls: 'freq-MONTHLY', hours: 0, count: 0 }
  ];
  displayRows.value.forEach(r => {
    if (!r.isRoutineVirtual) return;
    const h = Number(r.hours) || 0;
    if (String(r.rocDate).includes('日')) { buckets[0].hours += h; buckets[0].count++; }
    else if (String(r.rocDate).includes('週')) { buckets[1].hours += h; buckets[1].count++; }
    else { buckets[2].hours += h; buckets[2].count++; }
  });
  return buckets;
});

const dailyStats = computed(() => {
  const map = new Map();
  displayRows.value.forEach(r => {
    if (r.isRoutineVirtual) return;
    const d = String(r.rocDate || '').trim();
    if (!d) return;
    map.set(d, (map.get(d) || 0) + (Number(r.hours) || 0));
  });
  const arr = Array.from(map.entries())
    .map(([date, hours]) => ({ date, hours }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const maxH = Math.max(1, ...arr.map(x => x.hours));
  return arr.map(x => ({ ...x, heightPct: Math.max(10, Math.round((x.hours / maxH) * 100)) }));
});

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
.purple { color: #c084fc; }
.amber { color: #fbbf24; }
.emerald { color: #34d399; }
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

/* 切換列 */
.wl-view-switcher { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; background: rgba(15,23,42,0.72); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 8px 12px; }
.switcher-tabs { display: inline-flex; gap: 6px; background: #070d19; padding: 4px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.2); }
.tab-btn { background: transparent; border: none; color: #94a3b8; font-size: 12.5px; font-weight: 700; padding: 6px 14px; border-radius: 7px; cursor: pointer; transition: all 0.15s ease; }
.tab-btn:hover { color: #e2e8f0; }
.tab-btn.active { background: #0ea5e9; color: #070d19; font-weight: 800; }
.switcher-hint { font-size: 12px; }

/* 隱藏醜滑桿，保留捲動能力 */
.no-scroll { scrollbar-width: none; -ms-overflow-style: none; }
.no-scroll::-webkit-scrollbar { display: none; }

/* 儀表板 */
.wl-dashboard { display: flex; flex-direction: column; gap: 12px; }
.dash-stats-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.dash-stat-card { background: rgba(15,23,42,0.85); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; }
.stat-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.stat-label { font-size: 11.5px; color: #94a3b8; font-weight: 700; display: block; }
.stat-val { font-size: 20px; font-weight: 900; display: block; }
.stat-val small { font-size: 13px; color: #94a3b8; font-weight: 700; }
.stat-sub { font-size: 11px; color: #64748b; display: block; }

.mini-ring { width: 44px; height: 44px; flex-shrink: 0; }
.ring-bg { fill: none; stroke: rgba(148, 163, 184, 0.16); stroke-width: 4.5; }
.ring-purple-bg { fill: none; stroke: rgba(192, 132, 252, 0.35); stroke-width: 4.5; }
.ring-cyan { fill: none; stroke: #38bdf8; stroke-width: 4.5; stroke-linecap: round; }
.ring-emerald { fill: none; stroke: #34d399; stroke-width: 4.5; stroke-linecap: round; }
.ring-amber { fill: none; stroke: #fbbf24; stroke-width: 4.5; stroke-linecap: round; }

.dash-panels { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
.panel-card { background: rgba(15,23,42,0.85); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; }
.panel-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.panel-head h3 { margin: 0; font-size: 14.5px; font-weight: 800; color: #f8fafc; }
.pill-total { font-size: 11.5px; color: #7dd3fc; background: rgba(14, 165, 233, 0.14); border: 1px solid rgba(56, 189, 248, 0.28); padding: 2px 8px; border-radius: 999px; }

.donut-pair { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
.donut-box {
  position: relative;
  background: rgba(7, 13, 25, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 16px;
}
.donut-visual { position: relative; width: 144px; height: 144px; flex-shrink: 0; }
.donut-svg { width: 144px; height: 144px; }
.donut-track { fill: none; stroke: rgba(148, 163, 184, 0.14); stroke-width: 14; }
.donut-seg-purple { fill: none; stroke: #c084fc; stroke-width: 14; }
.donut-seg-cyan { fill: none; stroke: #38bdf8; stroke-width: 14; }
.donut-seg-emerald { fill: none; stroke: #34d399; stroke-width: 14; }
.donut-seg-blue { fill: none; stroke: #0284c7; stroke-width: 14; }
.donut-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.2;
  pointer-events: none;
}
.donut-center strong { font-size: 22px; color: #f8fafc; }
.donut-center span { font-size: 12px; color: #94a3b8; }
.donut-legend { display: flex; flex-direction: column; gap: 10px; font-size: 12.5px; color: #cbd5e1; flex: 1; min-width: 0; }
.legend-item { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.legend-item > span { display: flex; align-items: center; gap: 7px; }
.dot { width: 8px; height: 8px; border-radius: 999px; display: inline-block; }
.dot-purple { background: #c084fc; }
.dot-cyan { background: #38bdf8; }
.dot-emerald { background: #34d399; }
.dot-blue { background: #0284c7; }

.freq-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 2px; }
.freq-chip { display: inline-flex; align-items: center; gap: 6px; background: rgba(7,13,25,0.75); border: 1px solid rgba(148,163,184,0.18); border-radius: 8px; padding: 6px 10px; font-size: 12px; }

.bar-list { display: flex; flex-direction: column; gap: 10px; max-height: 280px; overflow-y: auto; padding-right: 2px; }
.bar-item { display: flex; flex-direction: column; gap: 4px; }
.bar-meta { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: #e2e8f0; }
.bar-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: inline-flex; align-items: center; }
.rank-badge { display: inline-flex; align-items: center; justify-content: center; min-width: 24px; height: 18px; padding: 0 5px; margin-right: 6px; border-radius: 5px; font-size: 10.5px; font-weight: 800; background: rgba(56, 189, 248, 0.16); color: #7dd3fc; }
.bar-val { color: #cbd5e1; white-space: nowrap; }
.bar-track { height: 10px; background: rgba(255,255,255,0.07); border-radius: 999px; overflow: hidden; }
.bar-fill { height: 100%; border-radius: 999px; transition: width 0.25s ease; }
.cyan-fill { background: linear-gradient(90deg, #0ea5e9, #38bdf8); box-shadow: 0 0 10px rgba(56, 189, 248, 0.25); }
.emerald-fill { background: linear-gradient(90deg, #10b981, #34d399); box-shadow: 0 0 10px rgba(52, 211, 153, 0.22); }

/* 單次日誌日期走勢：無滑桿、自適應柱寬 */
.trend-stage { position: relative; height: 196px; padding: 10px 8px 4px; border-radius: 12px; background: rgba(7, 13, 25, 0.65); border: 1px solid rgba(148, 163, 184, 0.14); overflow: hidden; }
.trend-gridlines { position: absolute; inset: 28px 12px 26px; display: flex; flex-direction: column; justify-content: space-between; pointer-events: none; }
.trend-gridlines span { border-top: 1px dashed rgba(148, 163, 184, 0.16); width: 100%; }
.trend-chart { position: relative; z-index: 1; display: grid; grid-template-columns: repeat(auto-fit, minmax(56px, 96px)); justify-content: center; align-items: end; gap: 14px; height: 100%; }
.trend-col { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 5px; }
.trend-val { font-size: 11px; font-weight: 800; color: #7dd3fc; }
.trend-track { width: 100%; flex: 1; display: flex; align-items: flex-end; padding: 0 6px; }
.trend-bar { width: 100%; min-height: 10px; background: linear-gradient(180deg, #38bdf8 0%, #0284c7 100%); border-radius: 8px 8px 4px 4px; box-shadow: 0 6px 16px rgba(14, 165, 233, 0.28); transition: height 0.25s ease; }
.trend-date { font-size: 11px; color: #cbd5e1; }
.dash-empty-sub { padding: 28px 12px; text-align: center; font-size: 12.5px; color: #64748b; }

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
.edit-col { width: 64px; text-align: center !important; white-space: nowrap; }
.btn-row-edit { background: rgba(56,189,248,0.14); border: 1px solid rgba(56,189,248,0.38); color: #7dd3fc; font-size: 11.5px; font-weight: 700; padding: 3px 8px; border-radius: 6px; cursor: pointer; white-space: nowrap; }
.btn-row-edit:hover { background: #0ea5e9; color: #070d19; }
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
.modal-top { z-index: 1020; }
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
.modal-footer-split { justify-content: space-between; align-items: center; flex-wrap: wrap; }
.modal-footer-right { display: flex; gap: 8px; }

@media (max-width: 1024px) {
  .dash-stats-grid { grid-template-columns: repeat(2, 1fr); }
  .dash-panels { grid-template-columns: 1fr; }
}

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

  .wl-kpis, .dash-stats-grid { grid-template-columns: 1fr; gap: 8px; }
  .kpi-val { font-size: 19px; }

  .wl-view-switcher { flex-direction: column; align-items: stretch; }
  .switcher-tabs { width: 100%; }
  .tab-btn { flex: 1; text-align: center; }

  .donut-pair { grid-template-columns: 1fr; }
  .donut-box { flex-direction: column; align-items: center; }
  .donut-visual, .donut-svg { width: 124px; height: 124px; }
  .donut-center strong { font-size: 19px; }
  .donut-legend { width: 100%; }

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
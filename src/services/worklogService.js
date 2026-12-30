const WORKLOG_GAS_URL =
  import.meta.env.VITE_WORKLOG_GAS_URL ||
  'https://script.google.com/macros/s/AKfycbzyvo8pE59kneyvd6DzO79QhFBhNAn6n9rD6ybQ90zJqAucESClHDfwzgYc8uShqnc/exec';

export function normalizeWorklogRole(operator = {}) {
  const raw = String(operator.viewerRole || operator.role || operator.roleLevel || 'USER')
    .trim()
    .toUpperCase();
  if (['ADMIN', 'DIRECTOR', 'DEPUTY_DIRECTOR', '主任', '副主任'].some(k => raw.includes(k))) {
    return 'ADMIN';
  }
  if (['SECTION', 'CHIEF', 'MANAGER', '課長'].some(k => raw.includes(k))) {
    return 'SECTION';
  }
  return 'USER';
}

async function postWorklogApi_(payload) {
  const res = await fetch(WORKLOG_GAS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  const json = await res.json();
  if (json.status !== 'success') {
    throw new Error(json.message || '工作日誌 API 執行失敗');
  }
  return json;
}

export async function fetchWorklogDashboard({
  operator = {},
  month = '',
  forceRefresh = false
} = {}) {
  const url = new URL(WORKLOG_GAS_URL);
  url.searchParams.set('action', 'getWorklogDashboard');
  url.searchParams.set('viewerEmpId', String(operator.employeeId || operator.empId || '').trim());
  url.searchParams.set('viewerDept', String(operator.department || operator.dept || '').trim());
  url.searchParams.set('viewerRole', normalizeWorklogRole(operator));
  if (month) url.searchParams.set('month', month);
  if (forceRefresh) url.searchParams.set('_t', String(Date.now()));

  const res = await fetch(url.toString(), { method: 'GET', cache: 'no-store' });
  const json = await res.json();
  if (json.status !== 'success') {
    throw new Error(json.message || '讀取工作日誌失敗');
  }
  return json.data || {};
}

export async function createWorklogRecord({ operator = {}, record = {} }) {
  const saveAsRoutine = Boolean(record.saveAsRoutine);
  const freq = saveAsRoutine
    ? String(record.routineFrequency || record.frequency || 'MONTHLY').trim().toUpperCase()
    : '';

  const payload = {
    action: 'createWorklog',
    empId: String(operator.employeeId || operator.empId || '').trim(),
    name: String(operator.name || '').trim(),
    dept: String(record.department || operator.department || operator.dept || '').trim(),
    rocDate: String(record.rocDate || '').trim(),
    startDate: String(record.startDate || '').trim(),
    startMonth: String(record.startMonth || '').trim(),
    category: String(record.category || 'R').trim().toUpperCase(),
    projectName: String(record.projectName || '').trim(),
    content: String(record.content || '').trim(),
    hours: Number(record.hours) || 0,
    status: '已完成',
    remark: String(record.remark || '').trim(),
    saveAsRoutine,
    routineFrequency: freq,
    frequency: freq
  };

  return postWorklogApi_(payload);
}

/**
 * 更新單次工作日誌（僅允許本人操作，由後端依 viewerEmpId 驗證）
 */
export async function updateWorklogRecord({ operator = {}, id, record = {} }) {
  return postWorklogApi_({
    action: 'updateWorklog',
    id: String(id || '').trim(),
    viewerEmpId: String(operator.employeeId || operator.empId || '').trim().toUpperCase(),
    dept: String(record.department || record.dept || operator.department || operator.dept || '').trim(),
    rocDate: String(record.rocDate || '').trim(),
    category: String(record.category || 'R').trim().toUpperCase(),
    projectName: String(record.projectName || '').trim(),
    content: String(record.content || '').trim(),
    hours: Number(record.hours) || 0,
    status: String(record.status || '已完成').trim(),
    remark: String(record.remark || '').trim()
  });
}

/**
 * 刪除單次工作日誌（僅允許本人操作，由後端依 viewerEmpId 驗證）
 */
export async function deleteWorklogRecord({ operator = {}, id }) {
  return postWorklogApi_({
    action: 'deleteWorklog',
    id: String(id || '').trim(),
    viewerEmpId: String(operator.employeeId || operator.empId || '').trim().toUpperCase()
  });
}

/**
 * 修改例行工作：舊筆壓上 endDate（生效日前一天），新增一筆新版本
 */
export async function updateRoutineWorklog({
  id,
  effectiveDate,
  effectiveMonth,
  category,
  projectName,
  content,
  hours,
  dept,
  remark = '',
  frequency = 'MONTHLY',
  routineFrequency
}) {
  const freq = String(routineFrequency || frequency || 'MONTHLY').trim().toUpperCase();
  return postWorklogApi_({
    action: 'updateRoutineWorklog',
    id: String(id || '').trim(),
    effectiveDate: String(effectiveDate || '').trim(),
    effectiveMonth: String(effectiveMonth || '').trim(),
    category: String(category || 'R').trim().toUpperCase(),
    projectName: String(projectName || '').trim(),
    content: String(content || '').trim(),
    hours: Number(hours) || 0,
    dept: String(dept || '').trim(),
    remark: String(remark || '').trim(),
    frequency: freq,
    routineFrequency: freq
  });
}

/**
 * 結束例行工作：僅寫入 endDate，保留歷史列
 */
export async function deleteRoutineWorklog({ id, endDate, endMonth }) {
  return postWorklogApi_({
    action: 'deleteRoutineWorklog',
    id: String(id || '').trim(),
    endDate: String(endDate || '').trim(),
    endMonth: String(endMonth || '').trim()
  });
}

/**
 * 刪除例行工作：直接永久刪除該列，不再呈現
 */
export async function hardDeleteRoutineWorklog({ id }) {
  return postWorklogApi_({
    action: 'hardDeleteRoutineWorklog',
    id: String(id || '').trim()
  });
}
// 若跟加班／系統共用同一個 GAS 部署網址，可直接沿用；也可改成獨立網址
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
  const payload = {
    action: 'createWorklog',
    empId: String(operator.employeeId || operator.empId || '').trim(),
    name: String(operator.name || '').trim(),
    dept: String(record.department || operator.department || operator.dept || '').trim(),
    rocDate: String(record.rocDate || '').trim(),
    startMonth: String(record.startMonth || '').trim(),
    category: String(record.category || 'R').trim().toUpperCase(),
    projectName: String(record.projectName || '').trim(),
    content: String(record.content || '').trim(),
    hours: Number(record.hours) || 0,
    status: '已完成',
    remark: '',
    saveAsRoutine: Boolean(record.saveAsRoutine)
  };

  return postWorklogApi_(payload);
}

/**
 * 修改例行工作：後端會將舊筆壓上 endMonth（effectiveMonth 前一個月），並新增一筆新版本（startMonth = effectiveMonth）
 */
export async function updateRoutineWorklog({
  id,
  effectiveMonth,
  category,
  projectName,
  content,
  hours,
  dept,
  remark = ''
}) {
  return postWorklogApi_({
    action: 'updateRoutineWorklog',
    id: String(id || '').trim(),
    effectiveMonth: String(effectiveMonth || '').trim(),
    category: String(category || 'R').trim().toUpperCase(),
    projectName: String(projectName || '').trim(),
    content: String(content || '').trim(),
    hours: Number(hours) || 0,
    dept: String(dept || '').trim(),
    remark: String(remark || '').trim()
  });
}

/**
 * 刪除例行工作：後端只會在 endMonth 結束時間畫押，不刪歷史列
 */
export async function deleteRoutineWorklog({ id, endMonth }) {
  return postWorklogApi_({
    action: 'deleteRoutineWorklog',
    id: String(id || '').trim(),
    endMonth: String(endMonth || '').trim()
  });
}
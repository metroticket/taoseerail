<template>
  <div class="app-root-shell">
    <!-- 1. 全域登入鎖定遮罩 -->
    <AccessLockModal
      ref="accessLockRef"
      @authorized="handleUserAuthorized"
    />

    <!-- 2. 授權通過後，依據 activeModule 顯示對應畫面 -->
    <template v-if="isSystemAuthorized">
      <!-- 預設首頁：科技風行控大廳 -->
      <PortalHomeView
        v-if="activeModule === 'portal'"
        :operator-name="operatorDisplay"
        @select-module="switchModule"
        @logout="handleSystemLogout"
      />

      <!-- 模組 01：即時運量與列車動態地圖 -->
      <MetroFlowMapView
        v-else-if="activeModule === 'map'"
        :is-system-authorized="isSystemAuthorized"
        @back-to-portal="switchModule('portal')"
      />

      <!-- 模組 02：加班管理儀表板 -->
      <OvertimeView
        v-else-if="activeModule === 'overtime'"
        :operator="currentUser"
        @back-to-portal="switchModule('portal')"
      />

      <!-- 模組 02 (舊預留)：工單狀況與派工看板 -->
      <div v-else-if="activeModule === 'workorder'" class="module-placeholder-page">
        <header class="module-sub-topbar">
          <button type="button" class="btn-back-portal" @click="switchModule('portal')">
            ← 返回票務大廳
          </button>
          <span class="sub-module-badge badge-amber">MOD // 02 工單狀況與派工看板</span>
        </header>
        <main class="placeholder-body">
          <div class="placeholder-card">
            <div class="ph-icon">🛠️</div>
            <h2>待開發123456</h2>
            <p>待開發123456</p>
            <button type="button" class="btn-return-main" @click="switchModule('portal')">
              返回功能選單大廳
            </button>
          </div>
        </main>
      </div>

      <!-- 模組 03：每日工作日誌表 (預留) -->
      <div v-else-if="activeModule === 'worklog'" class="module-placeholder-page">
        <header class="module-sub-topbar">
          <button type="button" class="btn-back-portal" @click="switchModule('portal')">
            ← 返回票務大廳
          </button>
          <span class="sub-module-badge badge-emerald">MOD // 03 每日工作日誌表</span>
        </header>
        <main class="placeholder-body">
          <div class="placeholder-card">
            <div class="ph-icon">📋</div>
            <h2>待開發123456</h2>
            <p>待開發123456</p>
            <button type="button" class="btn-return-main" @click="switchModule('portal')">
              返回功能選單大廳
            </button>
          </div>
        </main>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import AccessLockModal from './components/AccessLockModal.vue';
import PortalHomeView from './views/PortalHomeView.vue';
import MetroFlowMapView from './views/MetroFlowMapView.vue';
import OvertimeView from './views/OvertimeView.vue';

const isSystemAuthorized = ref(false);
const currentUser = ref(null);
const activeModule = ref('portal');

const operatorDisplay = computed(() => {
  if (!currentUser.value) return '已授權同仁';
  const { department, name, employeeId } = currentUser.value;
  if (name && employeeId) return `${name} (${employeeId})`;
  return name || employeeId || department || '已授權同仁';
});

function handleUserAuthorized(userPayload) {
  isSystemAuthorized.value = true;
  if (userPayload) {
    currentUser.value = userPayload;
  }
  activeModule.value = 'portal';
}

function switchModule(moduleKey) {
  activeModule.value = moduleKey;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function handleSystemLogout() {
  try {
    localStorage.clear();
  } catch (e) {}
  isSystemAuthorized.value = false;
  currentUser.value = null;
  activeModule.value = 'portal';
  window.location.reload();
}
</script>

<style scoped>
.app-root-shell {
  min-height: 100vh;
  width: 100%;
  background-color: #070d19;
  color: #f8fafc;
}
.module-placeholder-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: radial-gradient(circle at top right, rgba(14, 165, 233, 0.12), transparent 50%), #070d19;
}
.module-sub-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  background: rgba(15, 23, 42, 0.9);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(56, 189, 248, 0.25);
  position: sticky;
  top: 0;
  z-index: 50;
}
.btn-back-portal {
  background: rgba(56, 189, 248, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.45);
  color: #38bdf8;
  font-size: 13px;
  font-weight: 700;
  padding: 7px 14px;
  border-radius: 8px;
  cursor: pointer;
}
.btn-back-portal:hover {
  background: #38bdf8;
  color: #0f172a;
}
.sub-module-badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  font-weight: 800;
  padding: 5px 12px;
  border-radius: 999px;
}
.badge-amber { background: rgba(251, 191, 36, 0.15); color: #fbbf24; border: 1px solid rgba(251, 191, 36, 0.4); }
.badge-emerald { background: rgba(52, 211, 153, 0.15); color: #34d399; border: 1px solid rgba(52, 211, 153, 0.4); }
.placeholder-body { flex: 1; display: flex; align-items: center; justify-content: center; padding: 24px; }
.placeholder-card {
  max-width: 480px;
  width: 100%;
  background: rgba(15, 23, 42, 0.88);
  border: 1px solid rgba(56, 189, 248, 0.3);
  border-radius: 16px;
  padding: 32px 24px;
  text-align: center;
}
.ph-icon { font-size: 44px; margin-bottom: 12px; }
.placeholder-card h2 { margin: 0 0 10px 0; font-size: 20px; color: #f8fafc; }
.placeholder-card p { margin: 0 0 22px 0; font-size: 14px; line-height: 1.6; color: #94a3b8; }
.btn-return-main {
  background: linear-gradient(135deg, #0284c7, #0ea5e9);
  border: none;
  color: #ffffff;
  font-size: 14px;
  font-weight: 700;
  padding: 10px 20px;
  border-radius: 10px;
  cursor: pointer;
}
</style>
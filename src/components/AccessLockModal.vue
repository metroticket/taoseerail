<template>
  <Teleport to="body">
    <div v-if="!isAuthorized" class="auth-lock-backdrop">
      <div class="auth-lock-card">
        
        <!-- 頂部標題列 -->
        <div class="lock-header">
          <div class="lock-shield-icon">🔐</div>
          <h2 class="lock-title">TYM 智慧營運系統</h2>
          <p class="lock-subtitle">
            {{ isRegisterMode ? '同仁首次存取權限申請' : '桃園捷運即時數據與中控平台 · 請驗證存取身分' }}
          </p>
        </div>

        <!-- 視圖 A：登入表單 -->
        <form v-if="!isRegisterMode" class="lock-form" @submit.prevent="submitLogin">
          <div class="input-wrapper">
            <span class="input-icon">👤</span>
            <input
              v-model.trim="loginForm.employeeId"
              type="text"
              placeholder="請輸入工號"
              class="auth-input"
              required
            />
          </div>

          <div class="input-wrapper">
            <span class="input-icon">🔑</span>
            <input
              v-model="loginForm.password"
              type="password"
              placeholder="請輸入密碼"
              class="auth-input"
              required
            />
          </div>

          <!-- 錯誤或提示文字 -->
          <div v-if="messageText" class="feedback-banner" :class="isSuccess ? 'banner-success' : 'banner-error'">
            {{ messageText }}
          </div>

          <button type="submit" class="primary-btn" :disabled="isLoading">
            <span v-if="isLoading" class="btn-spinner">⏳</span>
            {{ isLoading ? '登入驗證中...' : '登入系統' }}
          </button>

          <button type="button" class="secondary-btn" @click="switchToRegister">
            首次申請權限
          </button>
        </form>

        <!-- 視圖 B：首次申請表單 -->
        <form v-else class="lock-form" @submit.prevent="submitRegister">
          <div class="input-wrapper">
            <span class="input-icon">🆔</span>
            <input
              v-model.trim="regForm.employeeId"
              type="text"
              placeholder="工號 (例如: T01234)"
              class="auth-input"
              required
            />
          </div>

          <!-- 所屬單位下拉選單 -->
          <div class="input-wrapper">
            <span class="input-icon">🏢</span>
            <select
              v-model="regForm.departmentSelect"
              class="auth-input auth-select"
              required
            >
              <option value="" disabled>請選擇所屬單位</option>
              <option value="票務中心">票務中心-中心本部</option>
              <option value="系統軟體課系統股">系統軟體課系統股</option>
              <option value="系統軟體課軟體股">系統軟體課軟體股</option>
              <option value="系統軟體課">系統軟體課</option>
              <option value="系統軟體課綠線系統股">系統軟體課綠線系統股</option>
              <option value="設備組件課北段維修股">設備組件課北段維修股</option>
              <option value="設備組件課南段維修股">設備組件課南段維修股</option>
              <option value="設備組件課綠線1股">設備組件課綠線1股</option>
              <option value="設備組件課">設備組件課</option>
              <option value="計核課">計核課</option>
              <option value="票證課">票證課</option>
              <option value="OTHER">其他(自行輸入)</option>
            </select>
          </div>

          <!-- 選擇「其他」時展開的手動輸入框 -->
          <div v-if="regForm.departmentSelect === 'OTHER'" class="input-wrapper slide-down">
            <span class="input-icon">✏️</span>
            <input
              v-model.trim="regForm.customDepartment"
              type="text"
              placeholder="請輸入所屬單位名稱"
              class="auth-input"
              required
            />
          </div>

          <!-- ⭐ 新增：申請權限角色下拉選單 -->
          <div class="input-wrapper">
            <span class="input-icon">🛡️</span>
            <select
              v-model="regForm.role"
              class="auth-input auth-select"
              required
            >
              <option value="USER">一般同仁</option>
              <option value="SECTION">課長</option>
              <option value="ADMIN">主管</option>
            </select>
          </div>

          <div class="input-wrapper">
            <span class="input-icon">👤</span>
            <input
              v-model.trim="regForm.name"
              type="text"
              placeholder="姓名"
              class="auth-input"
              required
            />
          </div>

          <div class="input-wrapper">
            <span class="input-icon">🔑</span>
            <input
              v-model="regForm.password"
              type="password"
              placeholder="設定登入密碼"
              class="auth-input"
              required
            />
          </div>

          <!-- 錯誤或提示文字 -->
          <div v-if="messageText" class="feedback-banner" :class="isSuccess ? 'banner-success' : 'banner-error'">
            {{ messageText }}
          </div>

          <button type="submit" class="primary-btn" :disabled="isLoading">
            <span v-if="isLoading" class="btn-spinner">⏳</span>
            {{ isLoading ? '資料送出中...' : '送出開通申請' }}
          </button>

          <button type="button" class="secondary-btn" @click="switchToLogin">
            ← 返回登入
          </button>
        </form>

        <div class="lock-footer-hint">
          ⏱ 登入成功後將保留授權 4 小時，逾時將自動登出
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';

const emit = defineEmits(['authorized']);

// GAS Web App 發布網址
const GAS_AUTH_API_URL = "https://script.google.com/macros/s/AKfycbzyvo8pE59kneyvd6DzO79QhFBhNAn6n9rD6ybQ90zJqAucESClHDfwzgYc8uShqnc/exec";
const AUTH_STORAGE_KEY = "_TYM_METRO_USER_AUTH";
const EXPIRE_DURATION_MS = 4 * 60 * 60 * 1000; // 4 小時有效

const isAuthorized = ref(false);
const isRegisterMode = ref(false);
const isLoading = ref(false);
const messageText = ref('');
const isSuccess = ref(false);

const loginForm = reactive({
  employeeId: '',
  password: ''
});

const regForm = reactive({
  employeeId: '',
  departmentSelect: '',
  customDepartment: '',
  role: 'USER', // 預設一般同仁
  name: '',
  password: ''
});

// 確保 user 物件一定包含標準大寫 role 欄位
const normalizeUser = (user) => {
  if (!user) return { role: 'USER' };
  return {
    ...user,
    role: String(user.role || 'USER').trim().toUpperCase()
  };
};

// 檢查本地 4 小時有效暫存
const checkExistingAuth = () => {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (raw) {
      const authData = JSON.parse(raw);
      if (Date.now() < authData.expiry) {
        const userWithRole = normalizeUser(authData.user);
        isAuthorized.value = true;
        emit('authorized', userWithRole);
        return true;
      } else {
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    }
  } catch (e) {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }
  isAuthorized.value = false;
  return false;
};

// 提交登入
const submitLogin = async () => {
  messageText.value = '';
  isSuccess.value = false;
  isLoading.value = true;

  try {
    const res = await fetch(GAS_AUTH_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify({
        action: "login",
        employeeId: loginForm.employeeId,
        password: loginForm.password
      })
    });

    const result = await res.json();

    if (result.status === 'success') {
      const userWithRole = normalizeUser(result.user);
      const authRecord = {
        expiry: Date.now() + EXPIRE_DURATION_MS,
        user: userWithRole
      };
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authRecord));
      isAuthorized.value = true;
      emit('authorized', userWithRole);
    } else {
      messageText.value = result.message || '登入失敗';
    }
  } catch (err) {
    console.error('Login Error:', err);
    messageText.value = '無法連線至驗證伺服器，請檢查網路';
  } finally {
    isLoading.value = false;
  }
};

// 提交首次權限申請
const submitRegister = async () => {
  messageText.value = '';
  isSuccess.value = false;

  const finalDepartment = regForm.departmentSelect === 'OTHER'
    ? regForm.customDepartment
    : regForm.departmentSelect;

  if (!finalDepartment) {
    messageText.value = '請選擇或輸入所屬單位';
    return;
  }

  isLoading.value = true;

  try {
    const res = await fetch(GAS_AUTH_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify({
        action: "register",
        employeeId: regForm.employeeId,
        department: finalDepartment,
        role: regForm.role, // 將申請權限一併傳給 GAS
        name: regForm.name,
        password: regForm.password
      })
    });

    const result = await res.json();

    if (result.status === 'success') {
      isSuccess.value = true;
      messageText.value = result.message || '申請已送出並寄發審核信通知管理員，開通後即可登入！';
      setTimeout(() => {
        loginForm.employeeId = regForm.employeeId;
        loginForm.password = '';
        switchToLogin();
      }, 2800);
    } else {
      messageText.value = result.message || '申請失敗';
    }
  } catch (err) {
    console.error('Register Error:', err);
    messageText.value = '連線異常，請稍候再試';
  } finally {
    isLoading.value = false;
  }
};

const switchToRegister = () => {
  isRegisterMode.value = true;
  messageText.value = '';
  isSuccess.value = false;
};

const switchToLogin = () => {
  isRegisterMode.value = false;
  messageText.value = '';
  isSuccess.value = false;
};

onMounted(() => {
  checkExistingAuth();
});
</script>

<style scoped>
.auth-lock-backdrop {
  position: fixed;
  inset: 0;
  z-index: 99999 !important;
  background: rgba(5, 10, 20, 0.88);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.auth-lock-card {
  width: 100%;
  max-width: 420px;
  background: #0b1120;
  border: 1.5px solid rgba(56, 189, 248, 0.4);
  border-radius: 18px;
  box-shadow: 0 25px 60px rgba(0, 0, 0, 0.85), 0 0 35px rgba(56, 189, 248, 0.2);
  padding: 30px 26px;
  display: flex;
  flex-direction: column;
  animation: cardFadeIn 0.3s cubic-bezier(0.16, 1, 0.3, 1);
  box-sizing: border-box;
}

@keyframes cardFadeIn {
  from { opacity: 0; transform: scale(0.92); }
  to { opacity: 1; transform: scale(1); }
}

.lock-header {
  text-align: center;
  margin-bottom: 20px;
}

.lock-shield-icon {
  font-size: 36px;
  margin-bottom: 6px;
}

.lock-title {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
  color: #f8fafc;
  letter-spacing: 0.8px;
}

.lock-subtitle {
  margin: 6px 0 0;
  font-size: 11px;
  color: #94a3b8;
  letter-spacing: 0.3px;
}

.lock-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.input-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.input-icon {
  position: absolute;
  left: 12px;
  font-size: 14px;
  pointer-events: none;
  z-index: 2;
}

.auth-input {
  width: 100%;
  background: rgba(15, 23, 42, 0.95);
  border: 1.5px solid rgba(255, 255, 255, 0.15);
  border-radius: 9px;
  padding: 10px 12px 10px 38px;
  font-size: 13.5px;
  color: #f8fafc;
  outline: none;
  transition: all 0.2s;
  box-sizing: border-box;
}

.auth-input:focus {
  border-color: #38bdf8;
  box-shadow: 0 0 10px rgba(56, 189, 248, 0.3);
}

/* 下拉選單專用微調 */
.auth-select {
  appearance: none;
  -webkit-appearance: none;
  cursor: pointer;
  padding-right: 32px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2338bdf8' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
}

.auth-select option {
  background-color: #0f172a;
  color: #f8fafc;
}

.slide-down {
  animation: slideDown 0.2s ease-out;
}

@keyframes slideDown {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}

.feedback-banner {
  font-size: 12px;
  padding: 8px 10px;
  border-radius: 6px;
  text-align: center;
  font-weight: 500;
  line-height: 1.4;
}

.banner-error {
  background: rgba(239, 68, 68, 0.15);
  border: 1px solid rgba(239, 68, 68, 0.3);
  color: #fca5a5;
}

.banner-success {
  background: rgba(16, 185, 129, 0.15);
  border: 1px solid rgba(16, 185, 129, 0.3);
  color: #6ee7b7;
}

.primary-btn {
  background: linear-gradient(135deg, #0284c7, #0369a1);
  border: none;
  border-radius: 9px;
  padding: 11px;
  color: #ffffff;
  font-size: 13.5px;
  font-weight: 700;
  letter-spacing: 0.5px;
  cursor: pointer;
  transition: opacity 0.2s;
}

.primary-btn:hover:not(:disabled) {
  opacity: 0.9;
}

.primary-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.secondary-btn {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: #94a3b8;
  border-radius: 9px;
  padding: 8px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.secondary-btn:hover {
  background: rgba(255, 255, 255, 0.05);
  color: #f1f5f9;
}

.lock-footer-hint {
  text-align: center;
  font-size: 10px;
  color: #64748b;
  margin-top: 16px;
}
</style>
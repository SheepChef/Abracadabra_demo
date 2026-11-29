/*
 * Copyright (C) 2025-2026 SheepChef (a.k.a. Haruka Hokuto)
 *
 * 这是一个源代码公开的软件。
 * 在遵守AIPL-1.2许可证的前提下，
 * 你可以自由复制，修改，分发，使用它。
 *
 * 查阅 Academic Innovation Protection License(AIPL) 来了解更多 .
 * 本作品应随附一份完整的 AIPL-1.2 许可证全文。
 *
 */
import { ref, reactive } from "vue";
import { getCookie } from "@/utils/cipherHelpers";
import {
  FEATURE_PROMOS,
  LINK_KEYWORDS,
  isFeaturePromoEnabled
} from "@/promo/promoConfig";

const PERSISTENT_COOKIE_MAX_AGE = 60 * 60 * 24 * 365 * 10; // 10 years

function readPersistentFlag(key) {
  let localHit = false;
  try {
    localHit = localStorage.getItem(key) === "1";
  } catch {
    /* ignore */
  }
  let cookieHit = false;
  try {
    cookieHit = getCookie(key) === "1";
  } catch {
    /* ignore */
  }
  return localHit || cookieHit;
}

function writePersistentFlag(key) {
  try {
    localStorage.setItem(key, "1");
  } catch {
    /* ignore */
  }
  try {
    document.cookie = `${key}=1; max-age=${PERSISTENT_COOKIE_MAX_AGE}; path=/; SameSite=Lax`;
  } catch {
    /* ignore */
  }
}

function clearPersistentFlag(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  try {
    document.cookie = `${key}=; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
  } catch {
    /* ignore */
  }
}

export function containsLinkKeyword(text, keywords = LINK_KEYWORDS) {
  if (typeof text !== "string" || !text) return false;
  const lower = text.toLowerCase();
  return keywords.some((kw) => lower.includes(kw));
}

/**
 * 通用可复用功能推介注册表控制器：
 * 支持多条独立功能推介的状态管理、localStorage + 持久 Cookie 双写、
 * 全局开关关闭自动清理，以及极客模式的一键重置。
 */
export function useFeaturePromo({
  enabled: platformEnabled = true,
  promos = FEATURE_PROMOS,
  triggers = {},
  actions = {}
} = {}) {
  const promoSwitchEnabled = isFeaturePromoEnabled();
  const enabled = Boolean(platformEnabled) && promoSwitchEnabled;
  const stateMap = reactive({});
  const activePromoId = ref(null);
  let pendingRetry = null;

  for (const [id, config] of Object.entries(promos)) {
    const { dialogDismissed: dKey, featureUsed: uKey } = config.storageKeys;
    if (platformEnabled && !promoSwitchEnabled) {
      clearPersistentFlag(dKey);
      clearPersistentFlag(uKey);
    }
    stateMap[id] = {
      dialogDismissed: enabled ? readPersistentFlag(dKey) : false,
      featureUsed: enabled ? readPersistentFlag(uKey) : false
    };
  }

  function isBadgeVisible(id) {
    if (!enabled) return false;
    const st = stateMap[id];
    return Boolean(st && !st.featureUsed);
  }

  function getActiveConfig() {
    return activePromoId.value ? promos[activePromoId.value] ?? null : null;
  }

  function intercept(id, context) {
    if (!enabled) return false;
    const st = stateMap[id];
    const shouldTrigger = triggers[id];
    if (!st || st.dialogDismissed || st.featureUsed) return false;
    if (typeof shouldTrigger !== "function" || !shouldTrigger(context)) return false;

    activePromoId.value = id;
    pendingRetry = typeof context?.retry === "function" ? context.retry : null;
    return true;
  }

  function acceptActive() {
    const id = activePromoId.value;
    if (!enabled || !id || !promos[id]) return;

    stateMap[id].dialogDismissed = true;
    writePersistentFlag(promos[id].storageKeys.dialogDismissed);
    activePromoId.value = null;

    actions[id]?.();
    const retry = pendingRetry;
    pendingRetry = null;
    retry?.();
  }

  function declineActive() {
    const id = activePromoId.value;
    if (enabled && id && promos[id]) {
      stateMap[id].dialogDismissed = true;
      writePersistentFlag(promos[id].storageKeys.dialogDismissed);
    }
    activePromoId.value = null;
    const retry = pendingRetry;
    pendingRetry = null;
    retry?.();
  }

  function cancelActive() {
    activePromoId.value = null;
    pendingRetry = null;
  }

  function markUsed(id) {
    if (!enabled) return;
    const st = stateMap[id];
    const cfg = promos[id];
    if (!st || !cfg || st.featureUsed) return;

    st.featureUsed = true;
    writePersistentFlag(cfg.storageKeys.featureUsed);
  }

  function resetAll() {
    activePromoId.value = null;
    pendingRetry = null;
    for (const [id, config] of Object.entries(promos)) {
      clearPersistentFlag(config.storageKeys.dialogDismissed);
      clearPersistentFlag(config.storageKeys.featureUsed);
      if (stateMap[id]) {
        stateMap[id].dialogDismissed = false;
        stateMap[id].featureUsed = false;
      }
    }
  }

  return {
    enabled,
    activePromoId,
    getActiveConfig,
    isBadgeVisible,
    intercept,
    acceptActive,
    declineActive,
    cancelActive,
    markUsed,
    resetAll
  };
}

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
import { ref, onUnmounted } from "vue";
import { M3eSnackbar } from "@m3e/web/snackbar";
import {
  readBoolStorage,
  writeBoolStorage,
  getSwVal,
  openDialog,
  closeDialog
} from "@/utils/cipherHelpers";

const GEEK_MODE_STORAGE_KEY = "abra-geek-mode";
const GEEK_TOOLTIPS_STORAGE_KEY = "abra-geek-tooltips";
const GEEK_ADV_DILUTION_STORAGE_KEY = "abra-geek-dilution";
const GEEK_HIGHLIGHT_STORAGE_KEY = "abra-geek-highlight";

export function useGeekMode({
  DilutionSampleMode,
  DilutionStyleRandomIndex,
  DilutionPayloadDistribution,
  currentInsight,
  showInsight,
  updateInsight
}) {
  const GeekMode = ref(readBoolStorage(GEEK_MODE_STORAGE_KEY));
  const EnableTooltips = ref(GeekMode.value && readBoolStorage(GEEK_TOOLTIPS_STORAGE_KEY));
  const GeekAdvancedDilution = ref(GeekMode.value && readBoolStorage(GEEK_ADV_DILUTION_STORAGE_KEY));
  const GeekHighlightPayload = ref(GeekMode.value && readBoolStorage(GEEK_HIGHLIGHT_STORAGE_KEY));

  let geekClickCount = 0;
  let geekClickTimer = null;

  onUnmounted(() => {
    clearTimeout(geekClickTimer);
  });

  function showGeekDialog() {
    closeDialog("AboutDialog");
    openDialog("GeekDialog");
  }

  function closeGeekDialog() {
    closeDialog("GeekDialog");
    openDialog("AboutDialog");
  }

  function onVersionItemClick() {
    if (GeekMode.value) {
      M3eSnackbar.open("您已处于极客模式");
      return;
    }
    geekClickCount += 1;
    clearTimeout(geekClickTimer);
    geekClickTimer = setTimeout(() => {
      geekClickCount = 0;
    }, 2000);

    if (geekClickCount >= 3 && geekClickCount < 7) {
      M3eSnackbar.open(`再点击 ${7 - geekClickCount} 次即可进入极客模式`);
    } else if (geekClickCount >= 7) {
      geekClickCount = 0;
      clearTimeout(geekClickTimer);
      GeekMode.value = true;
      writeBoolStorage(GEEK_MODE_STORAGE_KEY, true);
      currentInsight.value = "极客模式已激活";
      showInsight.value = true;
      M3eSnackbar.open("极客模式已激活");
    }
  }

  function resetGeekAdvancedDilutionSettings() {
    DilutionSampleMode.value = "SMART";
    DilutionStyleRandomIndex.value = 90;
    DilutionPayloadDistribution.value = "UNIFORM";
  }

  function onChangeEnableTooltips(e) {
    EnableTooltips.value = getSwVal(e);
    writeBoolStorage(GEEK_TOOLTIPS_STORAGE_KEY, EnableTooltips.value);
  }

  function onChangeGeekAdvancedDilution(e) {
    GeekAdvancedDilution.value = getSwVal(e);
    writeBoolStorage(GEEK_ADV_DILUTION_STORAGE_KEY, GeekAdvancedDilution.value);
    if (!GeekAdvancedDilution.value) {
      resetGeekAdvancedDilutionSettings();
    }
  }

  function onChangeGeekHighlightPayload(e) {
    GeekHighlightPayload.value = getSwVal(e);
    writeBoolStorage(GEEK_HIGHLIGHT_STORAGE_KEY, GeekHighlightPayload.value);
  }

  function disableGeekMode() {
    geekClickCount = 0;
    clearTimeout(geekClickTimer);
    GeekMode.value = false;
    EnableTooltips.value = false;
    GeekAdvancedDilution.value = false;
    GeekHighlightPayload.value = false;
    resetGeekAdvancedDilutionSettings();
    writeBoolStorage(GEEK_MODE_STORAGE_KEY, false);
    writeBoolStorage(GEEK_TOOLTIPS_STORAGE_KEY, false);
    writeBoolStorage(GEEK_ADV_DILUTION_STORAGE_KEY, false);
    writeBoolStorage(GEEK_HIGHLIGHT_STORAGE_KEY, false);
    closeDialog("GeekDialog");
    updateInsight("ENC");
    M3eSnackbar.open("已关闭极客模式");
  }

  return {
    GeekMode,
    EnableTooltips,
    GeekAdvancedDilution,
    GeekHighlightPayload,
    showGeekDialog,
    closeGeekDialog,
    onVersionItemClick,
    resetGeekAdvancedDilutionSettings,
    onChangeEnableTooltips,
    onChangeGeekAdvancedDilution,
    onChangeGeekHighlightPayload,
    disableGeekMode
  };
}

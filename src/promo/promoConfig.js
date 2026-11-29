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

/**
 * 功能推介全局开关。
 * 推介期结束后只需将此值设为 false 并重新构建，
 * 即可关闭所有推介 UI 渲染，并在页面加载时自动清除持久化标志位。
 */
export const ENABLE_FEATURE_PROMO = true;

export function isFeaturePromoEnabled() {
  if (typeof window !== "undefined" && window.__ABRA_FEATURE_PROMO__ === false) {
    return false;
  }
  return Boolean(ENABLE_FEATURE_PROMO);
}

export const LINK_KEYWORDS = [".com", ".net", ".org", ".cn", "magnet", "http"];

export const FEATURE_PROMOS = {
  dilution: {
    id: "dilution",
    icon: "auto_awesome",
    title: "试试「密文稀释」",
    titleHighlight: "「密文稀释」",
    description:
      "检测到你要加密的内容包含链接。密文稀释会把密文分散嵌入真实古籍与诗词句式中，显著改善密文外观，对方仍用同一密钥即可直接解密，旧版本对此完全兼容。",
    note: "稀释程度并非固定，可随时调整或关闭。建议仅用密文稀释加密关键信息，避免加密汉字。",
    primaryActionText: "试试看",
    secondaryActionText: "不再显示",
    storageKeys: {
      dialogDismissed: "abra_fp_dilution_d",
      featureUsed: "abra_fp_dilution_u"
    }
  }
};

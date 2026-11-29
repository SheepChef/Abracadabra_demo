<script setup>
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
defineProps({
  visible: {
    type: Boolean,
    default: true
  },
  label: {
    type: String,
    default: "新功能"
  }
});
</script>

<template>
  <m3e-badge v-if="visible" class="feature-promo-badge" size="large">{{ label }}</m3e-badge>
</template>

<style scoped>
.feature-promo-badge {
  --m3e-badge-container-color: var(--md-sys-color-primary);
  --m3e-badge-color: var(--md-sys-color-on-primary);
  --m3e-badge-shape: 9999px;
  --m3e-badge-large-size: 20px;
  --m3e-badge-large-font-size: 11px;
  --m3e-badge-large-font-weight: 600;
  --m3e-badge-large-line-height: 16px;
  --m3e-badge-large-tracking: 0.02em;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  vertical-align: middle;
}
</style>

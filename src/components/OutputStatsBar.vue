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
  stats: {
    type: Object,
    default: null
  }
});
</script>

<template>
  <m3e-chip-set class="output-stat-chips">
    <slot name="leading"></slot>
    <template v-if="stats">
      <m3e-chip
        v-if="stats.operation === 'DECRYPT' && stats.hmacVerified"
        variant="elevated"
        class="output-stat-chip output-stat-chip--hmac"
        title="HMAC 校验通过"
      >
        <m3e-icon slot="icon" name="verified_user"></m3e-icon>已验证
      </m3e-chip>
      <m3e-chip variant="outlined" class="output-stat-chip" :title="stats.sizeTitle">
        <m3e-icon slot="icon" :name="stats.sizeKind === 'CHARS' ? 'text_fields' : 'data_object'"></m3e-icon>{{ stats.sizeLabel }}
      </m3e-chip>
      <m3e-chip
        v-if="stats.operation === 'ENCRYPT' && stats.payloadRatioLabel"
        variant="outlined"
        class="output-stat-chip"
        :title="stats.payloadRatioTitle"
      >
        <m3e-icon slot="icon" name="pie_chart"></m3e-icon>{{ stats.payloadRatioLabel }}
      </m3e-chip>
      <m3e-chip
        v-if="stats.operation === 'ENCRYPT' && stats.expansionRatioLabel"
        variant="outlined"
        class="output-stat-chip output-stat-chip--expansion"
        :title="stats.expansionRatioTitle"
      >
        <m3e-icon slot="icon" name="open_in_full"></m3e-icon>{{ stats.expansionRatioLabel }}
      </m3e-chip>
    </template>
  </m3e-chip-set>
</template>

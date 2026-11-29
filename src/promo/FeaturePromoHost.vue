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
import { computed, unref } from "vue";
import FeaturePromoDialog from "@/components/promo/FeaturePromoDialog.vue";

const props = defineProps({
  promo: {
    type: Object,
    required: true
  }
});

const activeConfig = computed(() => props.promo?.getActiveConfig?.() ?? null);
const isOpen = computed(() => Boolean(unref(props.promo?.activePromoId) && activeConfig.value));
</script>

<template>
  <FeaturePromoDialog
    v-if="promo?.enabled"
    :open="isOpen"
    :enabled="promo.enabled"
    :icon="activeConfig?.icon"
    :title="activeConfig?.title || ''"
    :title-highlight="activeConfig?.titleHighlight || ''"
    :description="activeConfig?.description || ''"
    :note="activeConfig?.note || ''"
    :primary-action-text="activeConfig?.primaryActionText"
    :secondary-action-text="activeConfig?.secondaryActionText"
    @primary="promo.acceptActive()"
    @secondary="promo.declineActive()"
    @close="promo.cancelActive()"
  />
</template>

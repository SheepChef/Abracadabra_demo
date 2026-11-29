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
import { watch, computed, onUnmounted } from "vue";

const props = defineProps({
  open: {
    type: Boolean,
    default: false
  },
  enabled: {
    type: Boolean,
    default: true
  },
  icon: {
    type: String,
    default: "auto_awesome"
  },
  title: {
    type: String,
    default: ""
  },
  titleHighlight: {
    type: String,
    default: ""
  },
  description: {
    type: String,
    default: ""
  },
  note: {
    type: String,
    default: ""
  },
  primaryActionText: {
    type: String,
    default: "试试看"
  },
  secondaryActionText: {
    type: String,
    default: "取消"
  },
  closeOnBackdrop: {
    type: Boolean,
    default: true
  }
});

const emit = defineEmits(["primary", "secondary", "close"]);

const titleSegments = computed(() => {
  const full = props.title || "";
  const hl = props.titleHighlight || "";
  if (!hl) return { before: full, highlight: "", after: "" };
  const idx = full.indexOf(hl);
  if (idx === -1) return { before: full, highlight: "", after: "" };
  return {
    before: full.slice(0, idx),
    highlight: hl,
    after: full.slice(idx + hl.length)
  };
});

function onKeyDown(e) {
  if (e.key === "Escape" && props.open) {
    emit("close");
  }
}

watch(
  () => props.open && props.enabled,
  (active) => {
    if (active) {
      window.addEventListener("keydown", onKeyDown);
    } else {
      window.removeEventListener("keydown", onKeyDown);
    }
  },
  { immediate: true }
);

onUnmounted(() => {
  window.removeEventListener("keydown", onKeyDown);
});

function handleBackdropClick() {
  if (props.closeOnBackdrop) {
    emit("close");
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="promo-dialog-fade">
      <div
        v-if="enabled && open"
        class="promo-overlay"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        @click.self="handleBackdropClick"
      >
        <div class="promo-card">
          <div class="promo-body">
            <div class="promo-header">
              <div class="promo-icon-badge" aria-hidden="true">
                <m3e-icon :name="icon"></m3e-icon>
              </div>
              <h2 class="promo-title">
                <template v-if="titleSegments.highlight">
                  {{ titleSegments.before }}<span class="promo-title-highlight">{{ titleSegments.highlight }}</span>{{ titleSegments.after }}
                </template>
                <template v-else>{{ title }}</template>
              </h2>
            </div>

            <p v-if="description" class="promo-desc">{{ description }}</p>

            <div v-if="note" class="promo-note">
              <m3e-icon name="info" aria-hidden="true"></m3e-icon>
              <span>{{ note }}</span>
            </div>
          </div>

          <div class="promo-actions">
            <m3e-button variant="text" @click="emit('secondary')">
              {{ secondaryActionText }}
            </m3e-button>
            <m3e-button variant="filled" @click="emit('primary')">
              {{ primaryActionText }}
            </m3e-button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.promo-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.56);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.promo-card {
  position: relative;
  width: 100%;
  max-width: 420px;
  max-height: calc(100vh - 32px);
  border-radius: 24px;
  background: var(--md-sys-color-surface-container-high, #1d2026);
  color: var(--md-sys-color-on-surface, #e3e2e6);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-primary) 40%, var(--md-sys-color-outline-variant));
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.promo-body {
  padding: 24px 24px 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.promo-header {
  display: flex;
  align-items: center;
  gap: 12px;
}

.promo-icon-badge {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--md-sys-color-primary) 18%, transparent);
  color: var(--md-sys-color-primary);
  font-size: 22px;
}

.promo-title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
  line-height: 1.35;
  color: var(--md-sys-color-on-surface);
}

.promo-title-highlight {
  background: linear-gradient(120deg, var(--md-sys-color-primary), var(--md-sys-color-tertiary));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.promo-desc {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.6;
  color: var(--md-sys-color-on-surface-variant);
}

.promo-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--md-sys-color-surface-container) 85%, transparent);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.8rem;
  line-height: 1.45;
}

.promo-note m3e-icon {
  flex-shrink: 0;
  font-size: 17px;
  margin-top: 1px;
  color: var(--md-sys-color-primary);
}

.promo-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  padding: 8px 20px 18px;
}

.promo-dialog-fade-enter-active,
.promo-dialog-fade-leave-active {
  transition: opacity 0.2s ease;
}

.promo-dialog-fade-enter-active .promo-card {
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
}

.promo-dialog-fade-leave-active .promo-card {
  transition: transform 0.16s ease, opacity 0.16s ease;
}

.promo-dialog-fade-enter-from,
.promo-dialog-fade-leave-to {
  opacity: 0;
}

.promo-dialog-fade-enter-from .promo-card,
.promo-dialog-fade-leave-to .promo-card {
  opacity: 0;
  transform: scale(0.95) translateY(8px);
}
</style>

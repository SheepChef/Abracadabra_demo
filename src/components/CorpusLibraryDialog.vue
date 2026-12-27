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
import { inject, ref } from "vue";
import { HOME_CONTEXT_KEY } from "@/composables/homeContext";
import {
  formatCompactCorpusCount,
  formatByteSize
} from "@/utils/cipherHelpers";

const {
  CorpusList,
  ActiveCorpusId,
  CorpusPersistenceAvailable,
  CorpusBusy,
  CorpusDialogError,
  isCorpusLoaded,
  selectCorpus,
  preloadCorpus,
  importDilutionFiles,
  onSelectDilutionFile,
  deleteCorpus,
  closeCorpusLibraryDialog,
  triggerDilutionPicker
} = inject(HOME_CONTEXT_KEY);

const isDragOver = ref(false);
let dragDepth = 0;

function onDragEnter() {
  if (CorpusBusy.value) return;
  dragDepth += 1;
  isDragOver.value = true;
}

function onDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    isDragOver.value = false;
  }
}

function onDropFiles(e) {
  dragDepth = 0;
  isDragOver.value = false;
  if (CorpusBusy.value) return;
  importDilutionFiles(e.dataTransfer?.files);
}

function formatEntryMeta(entry) {
  const count = formatCompactCorpusCount(entry.sentenceCount || 0);
  if (entry.builtIn) {
    return `${count} · ${isCorpusLoaded(entry.id) ? "已载入" : "内置"}`;
  }
  const parts = [];
  const name = (entry.name || "").trim().toLowerCase();
  const tier = (entry.tier || "").trim().toLowerCase();
  if (tier && name !== tier) {
    parts.push(entry.tier);
  }
  parts.push(count);
  if (entry.byteLength != null) {
    parts.push(formatByteSize(entry.byteLength));
  }
  if (!entry.persistent) {
    parts.push("仅本次会话");
  } else if (isCorpusLoaded(entry.id)) {
    parts.push("已载入");
  }
  return parts.join(" · ");
}
</script>

<template>
  <m3e-dialog id="CorpusLibraryDialog">
    <div slot="header"
      style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; gap: 12px; margin-bottom: 8px;">
      <m3e-icon name="library_books" style="font-size: 55px; color: var(--md-sys-color-primary);"></m3e-icon>
      <span style="font-size: 24px;">稀释语料库</span>
    </div>

    <div
      class="corpus-dialog-body"
      :class="{ 'is-dragover': isDragOver }"
      @dragenter.prevent="onDragEnter"
      @dragover.prevent
      @dragleave="onDragLeave"
      @drop.prevent="onDropFiles"
    >
      <m3e-linear-progress-indicator v-if="CorpusBusy" mode="indeterminate"
        style="width: 100%;"></m3e-linear-progress-indicator>

      <div v-if="!CorpusPersistenceAvailable" class="corpus-persistence-hint">
        当前环境不支持本地持久化，仅本次会话有效。
      </div>

      <m3e-list variant="segmented" class="corpus-library-list">
        <m3e-list-item
          v-for="entry in CorpusList"
          :key="entry.id"
          class="corpus-library-item"
          :class="{ 'is-active': ActiveCorpusId === entry.id }"
          @click="!CorpusBusy && selectCorpus(entry.id)"
        >
          <m3e-radio
            slot="leading"
            :checked="ActiveCorpusId === entry.id ? true : undefined"
            :disabled="CorpusBusy ? true : undefined"
            @click.stop
            @change.stop="selectCorpus(entry.id)"
          ></m3e-radio>
          {{ entry.name }}
          <span slot="supporting-text">{{ formatEntryMeta(entry) }}</span>
          <div slot="trailing" class="corpus-item-actions">
            <m3e-icon-button
              v-if="!isCorpusLoaded(entry.id)"
              size="small"
              :disabled="CorpusBusy ? true : undefined"
              title="预载入"
              @click.stop="preloadCorpus(entry.id)"
            >
              <m3e-icon name="bolt"></m3e-icon>
            </m3e-icon-button>
            <m3e-icon-button
              v-if="!entry.builtIn"
              size="small"
              :disabled="CorpusBusy ? true : undefined"
              title="删除"
              @click.stop="deleteCorpus(entry.id)"
            >
              <m3e-icon name="delete"></m3e-icon>
            </m3e-icon-button>
          </div>
        </m3e-list-item>
      </m3e-list>

      <input type="file" id="dilutionFileIn" accept=".dilution,application/octet-stream" multiple style="display:none"
        @change="onSelectDilutionFile" />
      <m3e-button variant="filled" :disabled="CorpusBusy ? true : undefined" @click="triggerDilutionPicker"
        style="width: 100%;">
        <m3e-icon slot="icon" name="upload_file"></m3e-icon>{{ CorpusBusy ? '处理中...' : (isDragOver ? '松开导入' : '添加语料') }}
      </m3e-button>

      <div v-if="CorpusDialogError" class="info-card error" style="padding:10px 12px;font-size:0.85rem;">
        <m3e-icon name="error"></m3e-icon>
        <div class="info-text">{{ CorpusDialogError }}</div>
      </div>
    </div>

    <div slot="actions" end>
      <m3e-button variant="tonal" :disabled="CorpusBusy ? true : undefined"
        @click="closeCorpusLibraryDialog">完成</m3e-button>
    </div>
  </m3e-dialog>
</template>

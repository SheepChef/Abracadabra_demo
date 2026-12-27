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
import { ref, computed } from "vue";
import { Abracadabra } from "abracadabra-cn";
import { M3eSnackbar } from "@m3e/web/snackbar";
import {
  openDialog,
  closeDialog,
  formatCorpusEntrySummary
} from "@/utils/cipherHelpers";
import {
  canUseCorpusIndexedDB,
  readActiveCorpusId,
  writeActiveCorpusId,
  listCorpusMeta,
  saveCorpusRecord,
  readCorpusBlob,
  deleteCorpusRecord
} from "@/utils/corpusStorage";

export const STD_CORPUS_ID = "std";

const STD_ENTRY = Object.freeze({
  id: STD_CORPUS_ID,
  name: "Std",
  tier: "Std",
  sentenceCount: 120000,
  types: ["B", "S", "C"],
  byteLength: null,
  builtIn: true,
  persistent: true,
  addedAt: 0
});

let cachedStdCorpus = null;
let cachedCustomId = null;
let cachedCustomCorpus = null;
const sessionBlobs = new Map();

const waitForRender = () =>
  new Promise((resolve) => {
    requestAnimationFrame(() => {
      setTimeout(resolve, 0);
    });
  });

function extractCorpusTypes(corpus) {
  const types = [];
  if (corpus?.B) types.push("B");
  if (corpus?.S) types.push("S");
  if (corpus?.C) types.push("C");
  return types;
}

function getCorpusSentenceCount(corpus) {
  return (
    (corpus?.B?.Metadata?.SentenceCount || 0) +
    (corpus?.S?.Metadata?.SentenceCount || 0) +
    (corpus?.C?.Metadata?.SentenceCount || 0)
  );
}

function makeCorpusId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `corpus_${crypto.randomUUID()}`;
  }
  return `corpus_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeUniqueCorpusName(preferred, existingList) {
  const base = (preferred || "").trim() || "自定义语料库";
  const used = new Set(existingList.map((e) => (e.name || "").trim()));
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base} (${index})`)) {
    index += 1;
  }
  return `${base} (${index})`;
}

export function useCorpusLibrary() {
  const CorpusList = ref([STD_ENTRY]);
  const ActiveCorpusId = ref(STD_CORPUS_ID);
  const CorpusPersistenceAvailable = ref(canUseCorpusIndexedDB());
  const CorpusBusy = ref(false);
  const CorpusDialogError = ref("");
  const isStdLoaded = ref(Boolean(cachedStdCorpus));
  const loadedCustomId = ref(cachedCustomId);

  const initPromise = (async () => {
    const savedId = readActiveCorpusId();
    if (CorpusPersistenceAvailable.value) {
      try {
        const metas = await listCorpusMeta();
        CorpusList.value = [
          STD_ENTRY,
          ...metas.map((m) => ({
            ...m,
            builtIn: false,
            persistent: true
          }))
        ];
      } catch {
        CorpusPersistenceAvailable.value = false;
        CorpusList.value = [STD_ENTRY];
      }
    }
    if (savedId && CorpusList.value.some((entry) => entry.id === savedId)) {
      ActiveCorpusId.value = savedId;
    } else {
      ActiveCorpusId.value = STD_CORPUS_ID;
      writeActiveCorpusId(STD_CORPUS_ID);
    }
  })();

  const ActiveCorpusEntry = computed(() =>
    CorpusList.value.find((entry) => entry.id === ActiveCorpusId.value) || STD_ENTRY
  );

  const ActiveCorpusSummary = computed(() =>
    formatCorpusEntrySummary(ActiveCorpusEntry.value)
  );

  function isCorpusLoaded(id) {
    return id === STD_CORPUS_ID ? isStdLoaded.value : loadedCustomId.value === id;
  }

  function hasCachedActiveCorpus() {
    if (ActiveCorpusId.value === STD_CORPUS_ID) {
      return Boolean(cachedStdCorpus);
    }
    return cachedCustomId === ActiveCorpusId.value && Boolean(cachedCustomCorpus);
  }

  function getCachedActiveCorpus() {
    if (ActiveCorpusId.value === STD_CORPUS_ID) {
      return cachedStdCorpus;
    }
    return cachedCustomId === ActiveCorpusId.value ? cachedCustomCorpus : null;
  }

  function setActiveCorpusInternal(id) {
    const entry = CorpusList.value.find((item) => item.id === id);
    if (!entry) return false;
    ActiveCorpusId.value = id;
    if (CorpusPersistenceAvailable.value && entry.persistent) {
      writeActiveCorpusId(id);
    } else {
      writeActiveCorpusId(STD_CORPUS_ID);
    }
    return true;
  }

  function selectCorpus(id) {
    if (CorpusBusy.value) return;
    setActiveCorpusInternal(id);
  }

  async function loadCorpusById(id) {
    await initPromise;
    if (id === STD_CORPUS_ID) {
      if (!cachedStdCorpus) {
        cachedStdCorpus = new Abracadabra.DilutionCorpus();
        isStdLoaded.value = true;
      }
      return cachedStdCorpus;
    }
    if (cachedCustomId === id && cachedCustomCorpus) {
      return cachedCustomCorpus;
    }
    const raw =
      sessionBlobs.get(id) ??
      (CorpusPersistenceAvailable.value ? await readCorpusBlob(id) : null);
    if (!raw) {
      throw new Error("无法从本地存储读取该语料库，请重新导入或切换回 Std。");
    }
    const corpus = await Abracadabra.DilutionCorpus.fromFile(raw);
    cachedCustomId = id;
    cachedCustomCorpus = corpus;
    loadedCustomId.value = id;
    return corpus;
  }

  async function ensureActiveCorpusLoaded() {
    await initPromise;
    return loadCorpusById(ActiveCorpusId.value);
  }

  async function preloadCorpus(id) {
    if (CorpusBusy.value) return;
    const entry = CorpusList.value.find((item) => item.id === id);
    if (!entry) return;
    CorpusDialogError.value = "";
    CorpusBusy.value = true;
    try {
      await waitForRender();
      await waitForRender();
      await loadCorpusById(id);
      setActiveCorpusInternal(id);
      M3eSnackbar.open(`已载入：${entry.name}`);
    } catch (err) {
      if (ActiveCorpusId.value === id) {
        setActiveCorpusInternal(STD_CORPUS_ID);
      }
      CorpusDialogError.value = err?.message || String(err);
    } finally {
      CorpusBusy.value = false;
    }
  }

  async function addParsedCorpusToLibrary(corpus, rawBytes, preferredName) {
    const id = makeCorpusId();
    const name = makeUniqueCorpusName(preferredName, CorpusList.value);
    const meta = {
      id,
      name,
      tier: corpus.Tier,
      types: extractCorpusTypes(corpus),
      sentenceCount: getCorpusSentenceCount(corpus),
      byteLength: rawBytes.byteLength,
      addedAt: Date.now()
    };

    let persistent = false;
    if (CorpusPersistenceAvailable.value) {
      try {
        await saveCorpusRecord(meta, rawBytes);
        persistent = true;
      } catch {
        sessionBlobs.set(id, rawBytes);
        persistent = false;
        M3eSnackbar.open("存储空间不足，仅本次会话有效");
      }
    } else {
      sessionBlobs.set(id, rawBytes);
    }

    cachedCustomId = id;
    cachedCustomCorpus = corpus;
    loadedCustomId.value = id;

    CorpusList.value = [
      ...CorpusList.value,
      { ...meta, builtIn: false, persistent }
    ];
    setActiveCorpusInternal(id);
    if (persistent || !CorpusPersistenceAvailable.value) {
      M3eSnackbar.open(`已添加：${name}`);
    }
  }

  async function importDilutionFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0 || CorpusBusy.value) return;

    CorpusDialogError.value = "";
    CorpusBusy.value = true;
    try {
      await waitForRender();
      await waitForRender();
      for (const file of files) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const corpus = Abracadabra.DilutionCorpus.fromBytes(bytes);
          const preferredName = file.name.replace(/\.dilution$/i, "").trim() || corpus.Tier;
          await addParsedCorpusToLibrary(corpus, bytes, preferredName);
        } catch (err) {
          const detail = err?.message || String(err);
          throw new Error(files.length > 1 ? `${file.name}：${detail}` : detail);
        }
      }
    } catch (err) {
      CorpusDialogError.value = `导入失败：${err?.message || String(err)}`;
    } finally {
      CorpusBusy.value = false;
    }
  }

  async function onSelectDilutionFile(e) {
    const files = e.target?.files;
    try {
      await importDilutionFiles(files);
    } finally {
      if (e.target) e.target.value = "";
    }
  }

  async function deleteCorpus(id) {
    if (id === STD_CORPUS_ID || CorpusBusy.value) return;
    const entry = CorpusList.value.find((item) => item.id === id);
    if (!entry) return;

    CorpusDialogError.value = "";
    CorpusBusy.value = true;
    try {
      if (entry.persistent && CorpusPersistenceAvailable.value) {
        try {
          await deleteCorpusRecord(id);
        } catch (err) {
          CorpusDialogError.value = `删除失败：${err?.message || String(err)}`;
          return;
        }
      }
      sessionBlobs.delete(id);
      if (cachedCustomId === id) {
        cachedCustomId = null;
        cachedCustomCorpus = null;
        loadedCustomId.value = null;
      }
      CorpusList.value = CorpusList.value.filter((item) => item.id !== id);
      if (ActiveCorpusId.value === id) {
        setActiveCorpusInternal(STD_CORPUS_ID);
      }
      M3eSnackbar.open(`已删除：${entry.name}`);
    } finally {
      CorpusBusy.value = false;
    }
  }

  function showCorpusLibraryDialog() {
    CorpusDialogError.value = "";
    openDialog("CorpusLibraryDialog");
  }

  function closeCorpusLibraryDialog() {
    if (CorpusBusy.value) return;
    CorpusDialogError.value = "";
    closeDialog("CorpusLibraryDialog");
  }

  function triggerDilutionPicker() {
    const el = document.getElementById("dilutionFileIn");
    if (el) el.click();
  }

  return {
    CorpusList,
    ActiveCorpusId,
    ActiveCorpusEntry,
    ActiveCorpusSummary,
    CorpusPersistenceAvailable,
    CorpusBusy,
    CorpusDialogError,
    isCorpusLoaded,
    hasCachedActiveCorpus,
    getCachedActiveCorpus,
    selectCorpus,
    loadCorpusById,
    ensureActiveCorpusLoaded,
    preloadCorpus,
    importDilutionFiles,
    onSelectDilutionFile,
    deleteCorpus,
    showCorpusLibraryDialog,
    closeCorpusLibraryDialog,
    triggerDilutionPicker
  };
}

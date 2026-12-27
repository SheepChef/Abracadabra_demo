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

const DB_NAME = "abracadabra-corpus-library";
const DB_VERSION = 1;
const META_STORE = "meta";
const BLOB_STORE = "blobs";
const ACTIVE_CORPUS_STORAGE_KEY = "abra-active-corpus-id";

let dbPromise = null;

export function canUseCorpusIndexedDB() {
  if (typeof __IS_SINGLEFILE__ !== "undefined" && __IS_SINGLEFILE__) {
    return false;
  }
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return false;
  }
  if (window.location?.protocol === "file:") {
    return false;
  }
  return true;
}

export function readActiveCorpusId() {
  try {
    return localStorage.getItem(ACTIVE_CORPUS_STORAGE_KEY) || "std";
  } catch {
    return "std";
  }
}

export function writeActiveCorpusId(id) {
  try {
    if (!id || id === "std") {
      localStorage.removeItem(ACTIVE_CORPUS_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_CORPUS_STORAGE_KEY, id);
    }
  } catch { /* ignore */ }
}

function openCorpusDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      dbPromise = null;
      reject(err);
      return;
    }

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = (event) => {
      const db = event.target.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error("IndexedDB open failed."));
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new Error("IndexedDB open blocked."));
    };
  });
  return dbPromise;
}

export async function listCorpusMeta() {
  const db = await openCorpusDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, "readonly");
    const req = tx.objectStore(META_STORE).getAll();
    req.onsuccess = () => {
      const list = Array.isArray(req.result) ? req.result : [];
      list.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error || new Error("Failed to list corpus metadata."));
  });
}

export async function saveCorpusRecord(meta, bytes) {
  const db = await openCorpusDB();
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: "application/octet-stream" });
  return new Promise((resolve, reject) => {
    const tx = db.transaction([META_STORE, BLOB_STORE], "readwrite");
    tx.objectStore(META_STORE).put({ ...meta });
    tx.objectStore(BLOB_STORE).put({ id: meta.id, data: blob });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Failed to save corpus."));
    tx.onabort = () => reject(tx.error || new Error("Failed to save corpus."));
  });
}

export async function readCorpusBlob(id) {
  const db = await openCorpusDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BLOB_STORE, "readonly");
    const req = tx.objectStore(BLOB_STORE).get(id);
    req.onsuccess = () => resolve(req.result?.data ?? null);
    req.onerror = () => reject(req.error || new Error("Failed to read corpus data."));
  });
}

export async function deleteCorpusRecord(id) {
  const db = await openCorpusDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([META_STORE, BLOB_STORE], "readwrite");
    tx.objectStore(META_STORE).delete(id);
    tx.objectStore(BLOB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Failed to delete corpus."));
    tx.onabort = () => reject(tx.error || new Error("Failed to delete corpus."));
  });
}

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
import { ref, computed, watch, nextTick } from "vue";
import { Abracadabra } from "abracadabra-cn";
import { M3eSnackbar } from "@m3e/web/snackbar";
import {
  fileToUint8Array,
  normalizeToUint8Array,
  isWeakPasswordWarningIgnored,
  openDialog,
  formatCompactCharCount,
  formatByteSize,
  formatPayloadRatio,
  formatExpansionRatio,
  getDataByteLength
} from "@/utils/cipherHelpers";

const SEGMENT_STAT_RENDER_LIMIT = 100;
const ENCRYPT_SEGMENT_SEPARATOR = "\n——\n";
const DEFAULT_KEY_WARNING = "正在使用默认密钥，这严重损害了加密安全性。";
const HEAVY_COMPUTE_INFO = "您正在执行密集计算。此过程可能需要一些时间并伴随页面卡顿或无响应，这是正常的计算过程，请耐心等待。";
const LEGACY_CIPHER_WARNING = "识别并解密了旧版魔曰密文。对旧版魔曰加密方法的支持已结束，请尽快迁移。";
const OLD_SIG_JP_RE = /[桜込凪雫実沢]/;
const OLD_SIG_CN_RE = /[玚俟玊欤瞐珏]/;

function extractLegacyCipherCandidate(inputData, inputMode) {
  let rawText = "";
  if (inputMode === "TEXT") {
    rawText = String(inputData ?? "");
  } else if (inputMode === "UINT8") {
    try {
      rawText = new TextDecoder("utf-8", { fatal: true }).decode(inputData);
    } catch {
      return null;
    }
  } else {
    return null;
  }

  const normalized = rawText.replace(/^\uFEFF/, "").replace(/\r/g, "");
  if (OLD_SIG_JP_RE.test(normalized) && OLD_SIG_CN_RE.test(normalized)) {
    return normalized;
  }
  return null;
}

function joinUint8ArraysWithSeparator(items, separator) {
  if (!items || items.length === 0) return new Uint8Array(0);
  const chunks = items.map((item) => normalizeToUint8Array(item));
  if (chunks.length === 1) return chunks[0];
  const sepBytes = new TextEncoder().encode(separator);
  let totalLength = sepBytes.byteLength * (chunks.length - 1);
  for (const chunk of chunks) totalLength += chunk.byteLength;
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (let i = 0; i < chunks.length; i++) {
    if (i > 0) {
      result.set(sepBytes, offset);
      offset += sepBytes.byteLength;
    }
    result.set(chunks[i], offset);
    offset += chunks[i].byteLength;
  }
  return result;
}

const waitForRender = () => {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      setTimeout(resolve, 0);
    });
  });
};

export function useCipherRunner({ config, geek, corpusLibrary, isAndroidApp, onBeforeEncrypt, onAfterEncrypt }) {
  // ── I/O State ───────────────────────────────────────────────────────
  const InputMode = ref("TEXT");
  const OutputMode = ref("TEXT");
  const InputText = ref("");
  const KeyText = ref("");
  const ShowPassword = ref(false);
  const OutputText = ref("");
  const OutputSegments = ref([]);
  const IsMultiSegment = ref(false);
  const OutputStats = ref(null);
  const SegmentStats = ref([]);
  const LastOutputMode = ref(null); // "TEXT" | "UINT8" | null
  const shouldRenderSegmentStats = computed(
    () => OutputSegments.value.length <= SEGMENT_STAT_RENDER_LIMIT
  );
  const ErrorMessage = ref("");
  const WarningMessage = ref("");
  const InfoMessage = ref("");
  const Loading = ref(false);

  // ── File Drop State ─────────────────────────────────────────────────
  const dropzoneActive = ref(false);
  const INFILE = ref(null);
  const FILENAME = ref("");
  const LastFileOutput = ref(null);
  const LastFileName = ref("");

  // ── Highlight State ─────────────────────────────────────────────────
  const LastActionMode = ref(null); // "ENC" | "DEC" | null
  const outputTextareaRef = ref(null);
  const outputMirrorRef = ref(null);
  const shouldHighlightPayload = computed(() =>
    geek.GeekMode.value &&
    geek.GeekHighlightPayload.value &&
    LastActionMode.value === "ENC" &&
    OutputMode.value === "TEXT" &&
    Boolean(OutputText.value)
  );

  let isProcessing = false;

  function isHeavyEncrypt(dataSize) {
    const isFile = InputMode.value === "UINT8";
    const usePbkdf2 = config.AdvancedEnc.value && config.UsePBKDF2.value;
    const useFlex = config.UseFlexible.value;
    const useDilution = config.UseDilution.value;
    const dilutionRate = config.DilutionTargetRatePct.value;
    const hasCachedCorpus = corpusLibrary.hasCachedActiveCorpus();
    const corpusEntry = corpusLibrary.ActiveCorpusEntry.value;
    const corpusSentenceCount = corpusEntry?.sentenceCount ?? 0;
    const corpusByteLength = corpusEntry?.byteLength ?? 0;

    if (useFlex && usePbkdf2) {
      const minSeg = Math.max(10, Number(config.FlexibleMin.value) || 20);
      const maxSeg = Math.max(minSeg, Number(config.FlexibleMax.value) || 80);
      const effectiveBytes = isFile ? dataSize : Math.floor(dataSize * 0.6);
      const estFlexSegments = Math.ceil(effectiveBytes / ((minSeg + maxSeg) / 2));
      if (estFlexSegments >= 7) return true;
    }

    if (useDilution) {
      if (!hasCachedCorpus && (corpusSentenceCount >= 450000 || corpusByteLength >= 6 * 1024 * 1024)) {
        return true;
      }
      if (isFile) {
        if (dataSize >= 1536) return true;
        if (dilutionRate <= 10 && dataSize >= 1024) return true;
        if (dilutionRate <= 3 && dataSize >= 384) return true;
      } else {
        if (dataSize >= 3 * 1024) return true;
        if (dilutionRate <= 5 && dataSize >= 1536) return true;
        if (dilutionRate <= 2 && dataSize >= 768) return true;
      }
    }

    if (isFile && dataSize >= 64 * 1024) return true;
    if (!isFile && dataSize >= 160 * 1024) return true;

    return false;
  }

  function isHeavyDecrypt(dataSize, isBear) {
    if (isBear) return false;

    const charLen = InputMode.value === "TEXT" ? InputText.value.length : Math.floor(dataSize / 3);
    const usePbkdf2Hint = config.AdvancedEnc.value && config.UsePBKDF2.value;

    if (usePbkdf2Hint && config.UseFlexible.value && charLen >= 2000) return true;
    if (charLen >= 250000) return true;

    return false;
  }

  async function enterHeavyLoading(isHeavy) {
    if (!isHeavy) return;
    Loading.value = true;
    const wasAlreadyHeavyInfo = InfoMessage.value === HEAVY_COMPUTE_INFO;
    InfoMessage.value = HEAVY_COMPUTE_INFO;
    await waitForRender();
    if (!wasAlreadyHeavyInfo) {
      await new Promise((r) => setTimeout(r, 220));
    }
    await waitForRender();
  }

  function buildEncryptStats(detailed, outputMode) {
    const ps = detailed?.PayloadStatistics;
    if (!ps) return null;
    const isBytes = outputMode === "UINT8";
    const sizeLabel = isBytes
      ? formatByteSize(ps.OutputByteLength)
      : formatCompactCharCount(ps.OutputCharacterCount);
    const sizeTitle = isBytes
      ? `输出大小：${ps.OutputByteLength.toLocaleString()} 字节`
      : `总字符数：${ps.OutputCharacterCount.toLocaleString()} 字（含标点）`;
    const payloadRatioLabel = formatPayloadRatio(ps.PayloadRatio);
    const payloadRatioTitle = ps.PayloadRatio != null
      ? `载荷率：${(ps.PayloadRatio * 100).toFixed(2)}%（载荷 ${ps.PayloadCharacterCount.toLocaleString()} / 总字符 ${ps.OutputCharacterCount.toLocaleString()}）`
      : "";
    const expansionRatioLabel = formatExpansionRatio(ps.ExpansionRatio);
    const expansionRatioTitle = ps.ExpansionRatio != null
      ? `膨胀倍数：${ps.ExpansionRatio.toFixed(2)}×（密文 ${formatByteSize(ps.OutputByteLength)} / 明文 ${formatByteSize(ps.InputByteLength)}）`
      : "";
    return {
      operation: "ENCRYPT",
      sizeKind: isBytes ? "BYTES" : "CHARS",
      sizeLabel,
      sizeTitle,
      payloadRatioLabel,
      payloadRatioTitle,
      expansionRatioLabel,
      expansionRatioTitle,
      hmacVerified: false
    };
  }

  function buildDecryptStats(items) {
    const totalBytes = items.reduce(
      (sum, item) => sum + (item.Metadata?.ByteLength ?? getDataByteLength(item.Data)),
      0
    );
    const hmacVerified = items.length > 0 && items.every((item) => item.Metadata?.HMACStatus === "VERIFIED");
    return {
      operation: "DECRYPT",
      sizeKind: "BYTES",
      sizeLabel: formatByteSize(totalBytes),
      sizeTitle: `明文大小：${totalBytes.toLocaleString()} 字节`,
      payloadRatioLabel: null,
      payloadRatioTitle: "",
      expansionRatioLabel: null,
      expansionRatioTitle: "",
      hmacVerified
    };
  }

  function buildEncryptSegmentStats(items) {
    return items.map((item) => {
      const charCount = item.PayloadStatistics?.OutputCharacterCount ?? 0;
      return {
        compactLabel: formatCompactCharCount(charCount),
        title: `本段字数：${charCount.toLocaleString()} 字`,
        hmacVerified: false
      };
    });
  }

  function buildDecryptSegmentStats(items) {
    return items.map((item) => {
      const byteLength = item.Metadata?.ByteLength ?? getDataByteLength(item.Data);
      return {
        compactLabel: formatByteSize(byteLength),
        title: `本段明文：${byteLength.toLocaleString()} 字节`,
        hmacVerified: item.Metadata?.HMACStatus === "VERIFIED"
      };
    });
  }

  function syncOutputHighlightScroll() {
    const ta = outputTextareaRef.value;
    const mirror = outputMirrorRef.value;
    if (!ta || !mirror) return;
    mirror.scrollTop = ta.scrollTop;
    mirror.scrollLeft = ta.scrollLeft;
  }

  watch([OutputText, shouldHighlightPayload], async () => {
    await nextTick();
    syncOutputHighlightScroll();
  });

  // ── Password Copy/Cut Helpers ───────────────────────────────────────
  function PasswordCopy(e) {
    e.preventDefault();
    const cryptoInput = e.target;
    const selectedRealText = cryptoInput.value.substring(cryptoInput.selectionStart, cryptoInput.selectionEnd);
    if (e.clipboardData) {
      e.clipboardData.setData("text/plain", selectedRealText);
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(selectedRealText);
    }
  }

  function PasswordCut(e) {
    e.preventDefault();
    const cryptoInput = e.target;
    const start = cryptoInput.selectionStart;
    const end = cryptoInput.selectionEnd;

    if (start === end) return;

    const selectedRealText = cryptoInput.value.substring(start, end);

    if (e.clipboardData) {
      e.clipboardData.setData("text/plain", selectedRealText);
    }

    cryptoInput.value = cryptoInput.value.substring(0, start) + cryptoInput.value.substring(end);
    cryptoInput.setSelectionRange(start, start);
    cryptoInput.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // ── File Helpers ────────────────────────────────────────────────────
  function dragEnter(e) { e.preventDefault(); dropzoneActive.value = true; }
  function dragLeave(e) { e.preventDefault(); dropzoneActive.value = false; }
  function dragOver(e) { e.preventDefault(); }
  function dropFile(e) {
    e.preventDefault();
    dropzoneActive.value = false;
    handleFiles(e.dataTransfer.files);
  }
  function selectFile(e) { handleFiles(e.target.files); }
  function triggerFilePicker() { document.querySelector("#fileIn").click(); }

  function handleFiles(files) {
    if (files && files.length > 0) {
      INFILE.value = files[0];
      FILENAME.value = files[0].name;
    } else {
      INFILE.value = null;
      FILENAME.value = "";
    }
  }

  async function downloadFile(fileName, mimeType, dataArr) {
    const u8 = normalizeToUint8Array(dataArr);

    if (isAndroidApp && window.cordova && window.cordova.file) {
      try {
        const blob = new Blob([u8], { type: mimeType || "application/octet-stream" });

        const saveToDir = (dirUrl, fName) => {
          return new Promise((resolve, reject) => {
            window.resolveLocalFileSystemURL(dirUrl, (dirEntry) => {
              dirEntry.getFile(fName, { create: true, exclusive: false }, (fileEntry) => {
                fileEntry.createWriter((fileWriter) => {
                  fileWriter.onwriteend = () => resolve(fileEntry.toURL());
                  fileWriter.onerror = (e) => reject(e);
                  fileWriter.write(blob);
                }, reject);
              }, reject);
            }, reject);
          });
        };

        try {
          const url = await saveToDir(window.cordova.file.externalRootDirectory + "Download/", fileName);
          console.log("File saved successfully to Download: " + url);
          InfoMessage.value = "文件已保存至下载目录(/Download)。";
        } catch (err) {
          console.warn("Failed to write to Download directory, falling back to externalDataDirectory", err);
          try {
            const url = await saveToDir(window.cordova.file.externalDataDirectory, fileName);
            console.log("File saved successfully to externalDataDirectory: " + url);
            InfoMessage.value = "无法写入公共目录，已保存至私有数据目录(Android/data)。";
          } catch (fallbackErr) {
            console.error("Failed to write file even with fallback", fallbackErr);
            const errCode = fallbackErr && fallbackErr.code ? `(错误码: ${fallbackErr.code})` : "";
            ErrorMessage.value = `保存文件失败，请检查存储权限设置。${errCode}`;
          }
        }
      } catch (e) {
        console.error("Error creating Blob for SAF", e);
        ErrorMessage.value = "处理文件二进制数据时发生错误，无法保存。";
      }
    } else {
      const blob = new Blob([u8], { type: mimeType || "application/octet-stream" });
      const a = document.createElement("a");
      const u = URL.createObjectURL(blob);
      a.href = u;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(u);
    }
  }

  function manualDownload() {
    if (LastFileOutput.value) {
      if (Array.isArray(LastFileOutput.value) && LastFileOutput.value.length > 0 && LastFileOutput.value[0] instanceof Uint8Array) {
        LastFileOutput.value.forEach((r, idx) => {
          let name = LastFileName.value;
          if (name.endsWith(".txt")) name = name.substring(0, name.length - 4);
          downloadFile(`${name}_msg${idx + 1}.bin`, "application/octet-stream", r);
        });
      } else {
        downloadFile(LastFileName.value, "application/octet-stream", LastFileOutput.value);
      }
    }
  }

  // ── Encrypt Logic ───────────────────────────────────────────────────
  async function ProcessEncNext(options = {}) {
    if (isProcessing) return;
    ErrorMessage.value = "";
    const hasInput = (InputMode.value === "TEXT" && Boolean(InputText.value)) || (InputMode.value === "UINT8" && Boolean(INFILE.value));
    const dataSize = InputMode.value === "UINT8" ? (INFILE.value ? INFILE.value.size : 0) : (InputText.value ? new TextEncoder().encode(InputText.value).length : 0);
    const isHeavy = hasInput && isHeavyEncrypt(dataSize);
    const keepDefaultKeyWarning =
      (KeyText.value === "" || KeyText.value === "ABRACADABRA") &&
      WarningMessage.value === DEFAULT_KEY_WARNING &&
      hasInput;
    if (!keepDefaultKeyWarning) {
      WarningMessage.value = "";
    }
    if (!(isHeavy && InfoMessage.value === HEAVY_COMPUTE_INFO)) {
      InfoMessage.value = "";
    }

    if (InputMode.value === "TEXT" && !InputText.value) { ErrorMessage.value = "请输入你要加密的文本内容。"; return; }
    if (InputMode.value === "UINT8" && !INFILE.value) { ErrorMessage.value = "请选择需要加密的文件。"; return; }

    if (!options?.skipPromo && onBeforeEncrypt?.({
      inputMode: InputMode.value,
      inputText: InputText.value,
      useDilution: config.UseDilution.value,
      retry: () => ProcessEncNext({ skipPromo: true })
    })) {
      if (keepDefaultKeyWarning) WarningMessage.value = "";
      if (isHeavy && InfoMessage.value === HEAVY_COMPUTE_INFO) InfoMessage.value = "";
      return;
    }

    if (!KeyText.value) {
      KeyText.value = "ABRACADABRA";
    }
    const key = KeyText.value;

    isProcessing = true;
    try {
      config.updateInsight("ENC");

      OutputText.value = "";
      IsMultiSegment.value = false;
      OutputSegments.value = [];
      OutputStats.value = null;
      SegmentStats.value = [];
      LastOutputMode.value = null;
      LastActionMode.value = null;
      LastFileOutput.value = null;
      LastFileName.value = "";

      await enterHeavyLoading(isHeavy);

      const Abra = new Abracadabra(InputMode.value, OutputMode.value);
      const inputData = InputMode.value === "TEXT" ? InputText.value : await fileToUint8Array(INFILE.value);

      if (key === "ABRACADABRA") {
        if (config.AdvancedEnc.value && !isWeakPasswordWarningIgnored()) {
          openDialog("WeakPasswordDialog");
          WarningMessage.value = DEFAULT_KEY_WARNING;
        } else {
          WarningMessage.value = DEFAULT_KEY_WARNING;
        }
      }

      const useAdvDilution = geek.GeekMode.value && geek.GeekAdvancedDilution.value;
      let dilutionConfigObj;
      if (config.UseDilution.value) {
        const targetRate = Number((config.DilutionTargetRatePct.value / 100).toFixed(2));
        const activeCorpus = corpusLibrary.getCachedActiveCorpus() ?? (await corpusLibrary.ensureActiveCorpusLoaded());
        dilutionConfigObj = new Abracadabra.DilutionConfig(
          true,
          targetRate,
          config.DilutionFilterMode.value,
          config.DilutionPoemFilterMode.value,
          useAdvDilution ? config.DilutionSampleMode.value : "SMART",
          useAdvDilution ? config.DilutionPayloadDistribution.value : "UNIFORM",
          activeCorpus,
          config.DilutionPoemAutoLineBreak.value,
          useAdvDilution ? config.DilutionStyleRandomIndex.value : 90
        );
      }

      const configStyle = {
        PunctuationMark: !config.ForceNoMark.value,
        RandomIndex: config.UseDilution.value ? config.DilutionRandomnessVal.value : config.RandomnessVal.value,
        PianwenMode: config.UseDilution.value ? false : config.ForcePian.value,
        LogicMode: config.UseDilution.value ? false : config.ForceLogi.value,
        Traditional: config.OutputTraditional.value,
        RandomParagraphing: [Number(config.WenyanMin.value), Math.max(Number(config.WenyanMin.value), Number(config.WenyanMax.value))],
        ...(dilutionConfigObj ? { DilutionConfig: dilutionConfigObj } : {})
      };

      const configAdv = {
        Enable: config.AdvancedEnc.value,
        UseStrongIV: config.UseStrongIV.value,
        UseHMAC: config.UseHMAC.value,
        UsePBKDF2: config.UsePBKDF2.value,
        UseTOTP: config.UseTOTP.value,
        TOTPTimeStep: Number(config.UseTOTP.value ? config.TOTPTimeStepVal.value : 4),
        TOTPBaseKey: config.UseTOTP.value ? (config.TOTPBasekeyVal.value || key) : undefined,
        TOTPEpoch: config.UseTOTP.value
          ? (config.TOTPEpochVal.value === "" ? Date.now() : Number(config.TOTPEpochVal.value))
          : undefined,
        FlexibleTransfer: {
          Enable: config.UseFlexible.value,
          UseAONT: config.UseAONT.value,
          MessageID: config.MessageID.value === "" ? -1 : Number(config.MessageID.value),
          RandomParagraphing: [Number(config.FlexibleMin.value), Math.max(Number(config.FlexibleMin.value), Number(config.FlexibleMax.value))]
        }
      };

      Abra.WenyanInput(inputData, "ENCRYPT", key, configStyle, configAdv);

      onAfterEncrypt?.({ useDilution: config.UseDilution.value });

      const detailed = Abra.Output({ Detailed: true });
      const isFlexibleOutput = Boolean(config.UseFlexible.value) || detailed.Items.length > 1;
      if (OutputMode.value === "TEXT") {
        if (isFlexibleOutput) {
          const segments = detailed.Items.map((item) => String(item.Data ?? ""));
          IsMultiSegment.value = true;
          OutputSegments.value = segments;
          OutputText.value = segments.join(ENCRYPT_SEGMENT_SEPARATOR);
          SegmentStats.value = buildEncryptSegmentStats(detailed.Items);
        } else {
          IsMultiSegment.value = false;
          OutputSegments.value = [];
          OutputText.value = String(detailed.Items[0]?.Data ?? "");
          SegmentStats.value = [];
        }
      } else {
        const raw = isFlexibleOutput
          ? joinUint8ArraysWithSeparator(detailed.Items.map((item) => item.Data), ENCRYPT_SEGMENT_SEPARATOR)
          : normalizeToUint8Array(detailed.Items[0]?.Data ?? new Uint8Array(0));
        const ts = new Date().toISOString().replace(/T/, "_").replace(/[:.]/g, "-").slice(0, 19);
        const fn = FILENAME.value ? `enc_${ts}_${FILENAME.value}.txt` : `Abracadabra_Enc_${ts}.txt`;
        LastFileOutput.value = raw;
        LastFileName.value = fn;
        downloadFile(fn, "application/octet-stream", raw);
        OutputText.value = "文件加密处理已完成，正在自动下载。您也可以点击下方按钮重新下载。";
      }
      LastActionMode.value = "ENC";
      LastOutputMode.value = OutputMode.value;
      OutputStats.value = buildEncryptStats(detailed, OutputMode.value);
    } catch (err) {
      const errStr = err.toString();
      if (errStr.indexOf("Unacceptable Payload Distribution Argument. \n    Minimal length should be higher than") != -1) {
        ErrorMessage.value = errStr.replace("Unacceptable Payload Distribution Argument. \n    Minimal length should be higher than", "分段参数无效：每段最小长度必须大于 ");
      } else if (errStr.includes("Cannot Complete Dilution Payload with Allowed Templates.")) {
        ErrorMessage.value = "稀释失败：当前允许的文体或诗体模板无法完成本次载荷分配，请尝试放宽过滤条件或调整目标载荷率。";
      } else if (errStr.includes("Empty Allowed Dilution Corpus.")) {
        ErrorMessage.value = "稀释失败：当前语料库中没有符合所选文体过滤条件的可用模板。";
      } else if (errStr.includes("Invalid Dilution Target Rate.")) {
        ErrorMessage.value = "稀释参数无效：目标载荷率必须在 1% 到 50% 之间。";
      } else {
        ErrorMessage.value = errStr;
      }
    } finally {
      if (InfoMessage.value === HEAVY_COMPUTE_INFO) {
        InfoMessage.value = "";
      }
      isProcessing = false;
      Loading.value = false;
    }
  }

  // ── Decrypt Logic ───────────────────────────────────────────────────
  async function ProcessDecNext() {
    if (isProcessing) return;
    ErrorMessage.value = "";
    WarningMessage.value = "";
    const hasInput = (InputMode.value === "TEXT" && Boolean(InputText.value)) || (InputMode.value === "UINT8" && Boolean(INFILE.value));
    const dataSize = InputMode.value === "UINT8" ? (INFILE.value ? INFILE.value.size : 0) : (InputText.value ? new TextEncoder().encode(InputText.value).length : 0);
    const isBear = InputMode.value === "TEXT" && InputText.value.startsWith("呋");
    const isHeavy = hasInput && isHeavyDecrypt(dataSize, isBear);
    if (!(isHeavy && InfoMessage.value === HEAVY_COMPUTE_INFO)) {
      InfoMessage.value = "";
    }

    if (!KeyText.value) {
      KeyText.value = "ABRACADABRA";
    }
    const key = KeyText.value;

    if (InputMode.value === "TEXT" && !InputText.value) { ErrorMessage.value = "请输入你要解密的文本内容。"; return; }
    if (InputMode.value === "UINT8" && !INFILE.value) { ErrorMessage.value = "请选择需要解密的文件。"; return; }

    isProcessing = true;
    try {
      config.updateInsight("DEC");

      OutputText.value = "";
      IsMultiSegment.value = false;
      OutputSegments.value = [];
      OutputStats.value = null;
      SegmentStats.value = [];
      LastOutputMode.value = null;
      LastActionMode.value = null;
      LastFileOutput.value = null;
      LastFileName.value = "";

      await enterHeavyLoading(isHeavy);

      const Abra = new Abracadabra(InputMode.value, OutputMode.value);

      if (isBear) {
        try {
          Abra.BearDecode(InputText.value);
          const detailed = Abra.Output({ Detailed: true });
          const bearData = detailed.Items[0]?.Data ?? "";
          if (OutputMode.value === "TEXT") {
            OutputText.value = String(bearData);
          } else {
            const ts = new Date().toISOString().replace(/T/, "_").replace(/[:.]/g, "-").slice(0, 19);
            const fn = `dec_${ts}_BearDecode.bin`;
            LastFileOutput.value = bearData;
            LastFileName.value = fn;
            downloadFile(fn, "application/octet-stream", bearData);
            OutputText.value = "文件解密处理已完成，正在自动下载。您也可以点击下方按钮重新下载。";
          }
          LastActionMode.value = "DEC";
          LastOutputMode.value = OutputMode.value;
          OutputStats.value = buildDecryptStats(detailed.Items);
          WarningMessage.value = "识别并解密了「与熊论道」密文，此加密方法无法保护信息安全，不应继续使用。";
          return;
        } catch { /* ignore */ }
      }

      const inputData = InputMode.value === "TEXT" ? InputText.value : await fileToUint8Array(INFILE.value);

      const configAdv = config.AdvancedEnc.value ? {
        TOTPBaseKey: config.UseTOTP.value ? (config.TOTPBasekeyVal.value || key) : undefined,
        TOTPEpoch: config.UseTOTP.value ? (config.TOTPEpochVal.value === "" ? Date.now() : Number(config.TOTPEpochVal.value)) : Date.now()
      } : undefined;

      let detailed = null;
      try {
        Abra.WenyanInput(inputData, "DECRYPT", key, null, configAdv);
        detailed = Abra.Output({ Detailed: true });
      } catch (err) {
        const legacyCandidate = extractLegacyCipherCandidate(inputData, InputMode.value);
        if (legacyCandidate !== null) {
          try {
            const oldAbra = new Abracadabra("TEXT", OutputMode.value);
            oldAbra.OldInput(legacyCandidate, "DECRYPT", key);
            const candidateDetailed = oldAbra.Output({ Detailed: true });
            if (candidateDetailed.Operation === "DECRYPT" && candidateDetailed.Format === "OLD") {
              detailed = candidateDetailed;
              WarningMessage.value = LEGACY_CIPHER_WARNING;
            }
          } catch { /* ignore and surface WenyanInput error below */ }
        }
        if (!detailed) {
          throw new Error("解密失败，密文损坏或密码错误：" + err.toString());
        }
      }

      if (detailed) {
        const failedIssues = detailed.Items.flatMap((item) => item.Issues || []);
        if (failedIssues.length > 0) {
          const failedNums = [...new Set(failedIssues.map((issue) => issue.SerialNumber))].join(", ");
          ErrorMessage.value = `至少一段密文的解密出现错误（失败分段序号：${failedNums}）。`;
        }
        const isFlexibleDec =
          detailed.Items.length > 1 ||
          detailed.Items.some((item) => item.Metadata?.FlexibleTransfer != null);

        if (OutputMode.value === "TEXT") {
          const isBinStr = (str) => typeof str === "string" && (str.includes("\uFFFD") || /[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(str));
          let hasBinary = false;
          const processedItems = detailed.Items.map((item) => {
            const val = item.Data;
            if (val instanceof Uint8Array || val instanceof ArrayBuffer) {
              const u8 = normalizeToUint8Array(val);
              let decoded;
              try {
                decoded = new TextDecoder("utf-8", { fatal: true }).decode(u8);
                if (isBinStr(decoded)) hasBinary = true;
              } catch {
                try {
                  decoded = new TextDecoder("gbk", { fatal: true }).decode(u8);
                  if (isBinStr(decoded)) hasBinary = true;
                } catch {
                  decoded = new TextDecoder("utf-8").decode(u8);
                  hasBinary = true;
                }
              }
              return decoded;
            }
            const str = String(val ?? "");
            if (isBinStr(str)) hasBinary = true;
            return str;
          });

          if (hasBinary) {
            InfoMessage.value = `检测到非文本数据。您解密出的可能是一个文件，或是您的输入有误。您可以尝试切换为「文件输出」并再次解密。`;
          }

          if (isFlexibleDec) {
            IsMultiSegment.value = true;
            OutputSegments.value = processedItems;
            OutputText.value = processedItems.join("\n\n");
            SegmentStats.value = buildDecryptSegmentStats(detailed.Items);
          } else {
            IsMultiSegment.value = false;
            OutputSegments.value = [];
            OutputText.value = processedItems[0] ?? "";
            SegmentStats.value = [];
          }
        } else {
          const ts = new Date().toISOString().replace(/T/, "_").replace(/[:.]/g, "-").slice(0, 19);
          let baseFn = FILENAME.value ? FILENAME.value : "Abracadabra_Result";
          if (baseFn.endsWith(".txt")) baseFn = baseFn.substring(0, baseFn.length - 4);
          const fn = `dec_${ts}_${baseFn}`;

          if (isFlexibleDec) {
            const buffers = detailed.Items.map((item) => item.Data);
            LastFileOutput.value = buffers;
            LastFileName.value = fn;
            buffers.forEach((r, idx) => {
              downloadFile(`${fn}_msg${idx + 1}.bin`, "application/octet-stream", r);
            });
            OutputText.value = `文件解密处理已完成，共提取出 ${buffers.length} 个独立文件，正在自动下载。您也可以点击下方按钮重新下载。`;
          } else {
            const buf = detailed.Items[0]?.Data ?? new Uint8Array(0);
            LastFileOutput.value = buf;
            LastFileName.value = fn + ".bin";
            downloadFile(fn + ".bin", "application/octet-stream", buf);
            OutputText.value = "文件解密处理已完成，正在自动下载。您也可以点击下方按钮重新下载。";
          }
        }
        LastActionMode.value = "DEC";
        LastOutputMode.value = OutputMode.value;
        OutputStats.value = buildDecryptStats(detailed.Items);
      }
    } catch (err) {
      ErrorMessage.value = err.toString();
    } finally {
      if (InfoMessage.value === HEAVY_COMPUTE_INFO) {
        InfoMessage.value = "";
      }
      isProcessing = false;
      Loading.value = false;
    }
  }

  function copyall() {
    if (!OutputText.value) return;
    navigator.clipboard.writeText(OutputText.value);
    M3eSnackbar.open("已复制全部密文到剪贴板！");
  }

  function copySegment(text, index) {
    navigator.clipboard.writeText(text);
    M3eSnackbar.open(`片段 ${index} 已复制！`);
  }

  function clearInputText() {
    const el = document.querySelector("#MainTextInput");
    if (el) el.value = "";
    InputText.value = "";
  }

  return {
    InputMode,
    OutputMode,
    InputText,
    KeyText,
    ShowPassword,
    OutputText,
    OutputSegments,
    IsMultiSegment,
    OutputStats,
    SegmentStats,
    LastOutputMode,
    shouldRenderSegmentStats,
    ErrorMessage,
    WarningMessage,
    InfoMessage,
    Loading,
    dropzoneActive,
    INFILE,
    FILENAME,
    LastFileOutput,
    LastActionMode,
    outputTextareaRef,
    outputMirrorRef,
    shouldHighlightPayload,
    syncOutputHighlightScroll,
    PasswordCopy,
    PasswordCut,
    dragEnter,
    dragLeave,
    dragOver,
    dropFile,
    selectFile,
    triggerFilePicker,
    manualDownload,
    ProcessEncNext,
    ProcessDecNext,
    copyall,
    copySegment,
    clearInputText
  };
}

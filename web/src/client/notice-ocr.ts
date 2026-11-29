import { createWorker, OEM, PSM, type Line, type Worker } from "tesseract.js";
import type { PDFPageProxy } from "pdfjs-dist";
import workerPath from "tesseract.js/dist/worker.min.js?url";
import corePath from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";
import simdCorePath from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import { simd } from "wasm-feature-detect";
import {
  classifyNotice,
  isSubjectHeading,
  type NoticeLine,
  type NoticePage,
} from "./notice-classifier";

const maxFileSize = 15 * 1024 * 1024;
const maxPages = 16;

function lineParts(line: Line, width: number): NoticeLine[] {
  if (!line.words.length) return [];
  const result: NoticeLine[] = [];
  const gap = Math.max((line.bbox.y1 - line.bbox.y0) * 2.8, width * 0.045);
  let text = "";
  let left = 0;
  let right = 0;
  let top = 0;
  let bottom = 0;
  const run = line.baseline.x1 - line.baseline.x0;
  const slope = run ? (line.baseline.y1 - line.baseline.y0) / run : 0;
  const push = () => {
    if (text)
      result.push({
        text,
        left,
        right,
        top,
        bottom,
        confidence: line.confidence,
        slope,
      });
  };
  for (const word of line.words) {
    if (!word.text.trim()) continue;
    if (!text || word.bbox.x0 - right > gap) {
      push();
      text = word.text;
      left = word.bbox.x0;
      top = word.bbox.y0;
      bottom = word.bbox.y1;
    } else {
      text += " " + word.text;
      top = Math.min(top, word.bbox.y0);
      bottom = Math.max(bottom, word.bbox.y1);
    }
    right = word.bbox.x1;
  }
  push();
  return result;
}

async function recognize(
  worker: Worker,
  canvas: HTMLCanvasElement,
  source: string,
  mode: PSM,
): Promise<NoticePage> {
  await worker.setParameters({
    tessedit_pageseg_mode: mode,
    user_defined_dpi: "220",
  });
  const { data } = await worker.recognize(
    canvas,
    {},
    { text: true, blocks: true },
  );
  const lines = (data.blocks ?? []).flatMap((block) =>
    block.paragraphs.flatMap((paragraph) =>
      paragraph.lines.flatMap((line) => lineParts(line, canvas.width)),
    ),
  );
  return { source, width: canvas.width, text: data.text, lines };
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Could not open the notice in this browser.");
  return { canvas, context };
}

function noticeSlope(image: ImageBitmap) {
  const scale = Math.min(1, 720 / image.width);
  const width = image.width * scale * 0.52;
  const height = image.height * scale * 0.65;
  const { canvas, context } = makeCanvas(width, height);
  context.drawImage(
    image,
    image.width * 0.39,
    image.height * 0.06,
    image.width * 0.52,
    image.height * 0.65,
    0,
    0,
    width,
    height,
  );
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const points: [number, number][] = [];
  const signal = (x: number, y: number) =>
    pixels[(y * canvas.width + x) * 4 + 1];
  for (let y = 0; y < canvas.height; y += 2) {
    for (let x = 7; x < canvas.width; x += 2) {
      if (signal(x, y) < 120 && signal(x - 6, y) > 148) points.push([x, y]);
    }
  }
  if (points.length < 150) return 0;
  let best = 0;
  let score = 0;
  const rows = new Uint16Array(canvas.height + canvas.width * 2);
  for (let step = -23; step <= 23; step++) {
    const slope = step / 100;
    rows.fill(0);
    for (const [x, y] of points)
      rows[Math.round(y - slope * x + canvas.width)]++;
    let strength = 0;
    for (const count of rows) strength += count * count;
    if (strength > score) {
      score = strength;
      best = slope;
    }
  }
  return best;
}

function tableDividers(image: ImageBitmap) {
  const scale = Math.min(1, 720 / image.width);
  const { canvas, context } = makeCanvas(
    image.width * scale,
    image.height * scale,
  );
  const { width, height } = canvas;
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  const luminance = (x: number, y: number) => pixels[(y * width + x) * 4 + 1];
  const groups: [number, number][][] = [[], [], []];
  for (let y = Math.ceil(height * 0.095); y < height * 0.83; y += 2) {
    for (let x = Math.ceil(width * 0.095); x < width * 0.91; x += 2) {
      const side = Math.min(luminance(x, y - 5), luminance(x, y + 5));
      if (side > 117 && luminance(x, y) < side - 20) {
        groups[x < width * 0.29 ? 0 : x < width * 0.49 ? 1 : 2].push([
          x - width / 2,
          y,
        ]);
      }
    }
  }
  const span = height + width * 2;
  const votes = groups.map(() => new Uint16Array(span));
  const strengths = new Uint16Array(span);
  const slopes = new Float32Array(span);
  for (let step = -22; step <= 23; step += 1.2) {
    const slope = step / 100;
    for (const [group, points] of groups.entries()) {
      votes[group].fill(0);
      for (const [x, y] of points)
        votes[group][Math.round(y - x * slope) + width]++;
    }
    for (let index = width; index < width + height; index++) {
      const left = votes[0][index - 1] + votes[0][index] + votes[0][index + 1];
      const middle =
        votes[1][index - 1] + votes[1][index] + votes[1][index + 1];
      const right = votes[2][index - 1] + votes[2][index] + votes[2][index + 1];
      if (left < 17 || middle < 15 || right < 19) continue;
      const count = left + middle + right;
      if (count > strengths[index]) {
        strengths[index] = count;
        slopes[index] = slope;
      }
    }
  }
  const cutoff = Math.max(70, Math.max(...strengths) * 0.49);
  const peaks = [...strengths.keys()]
    .filter((index) => strengths[index] >= cutoff)
    .sort((a, b) => strengths[b] - strengths[a]);
  const selected: { y: number; slope: number }[] = [];
  for (const index of peaks) {
    const y = (index - width) / scale;
    if (
      selected.every(
        (divider) => Math.abs(y - divider.y) > image.height * 0.025,
      )
    )
      selected.push({ y, slope: slopes[index] });
  }
  return selected.sort((a, b) => a.y - b.y);
}

async function readColumn(
  worker: Worker,
  image: ImageBitmap,
  source: string,
  slope: number,
  left: number,
  right: number,
  mode: PSM,
) {
  const start = image.width * left;
  const end = image.width * right;
  const top = image.height * 0.025;
  const sectionHeight = image.height * 0.83;
  const width = end - start;
  const scale = Math.min(3.2, 2550 / sectionHeight);
  const pad = Math.ceil(Math.abs(slope) * width + 10);
  const { canvas, context } = makeCanvas(
    width * scale,
    (sectionHeight + 2 * pad) * scale,
  );
  try {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(scale, -slope * scale, 0, scale, 0, pad * scale);
    context.filter = "grayscale(1) contrast(1.4)";
    context.imageSmoothingQuality = "high";
    context.drawImage(
      image,
      start,
      top,
      width,
      sectionHeight,
      0,
      0,
      width,
      sectionHeight,
    );
    const column = await recognize(worker, canvas, source, mode);
    const lines = column.lines.map((line) => ({
      ...line,
      left: start + line.left / scale,
      right: start + line.right / scale,
      top: top + line.top / scale + (slope * line.left) / scale - pad,
      bottom: top + line.bottom / scale + (slope * line.left) / scale - pad,
      slope: slope + (line.slope ?? 0),
    }));
    return { ...column, width: image.width, lines };
  } finally {
    canvas.width = 1;
    canvas.height = 1;
  }
}

async function imagePage(worker: Worker, file: File) {
  const image = await createImageBitmap(file);
  const scale = Math.min(2.5, 2200 / Math.max(image.width, image.height));
  const { canvas, context } = makeCanvas(
    image.width * scale,
    image.height * scale,
  );
  try {
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const original = await recognize(
      worker,
      canvas,
      file.name,
      PSM.SPARSE_TEXT,
    );
    if (image.height < image.width || image.height > image.width * 2.5)
      return original;
    const slope = noticeSlope(image);
    const roster = await readColumn(
      worker,
      image,
      file.name,
      slope,
      0.34,
      0.94,
      PSM.SINGLE_BLOCK,
    );
    const room = await readColumn(
      worker,
      image,
      file.name,
      slope,
      0.06,
      0.46,
      PSM.SPARSE_TEXT,
    );
    const rosterCount = (roster.text.match(/L?CHN\d{2}[A-Z]{2}\d{3}/gi) ?? [])
      .length;
    const fullCount = (original.text.match(/L?CHN\d{2}[A-Z]{2}\d{3}/gi) ?? [])
      .length;
    if (rosterCount < Math.max(5, fullCount * 0.85)) return original;
    const originalLines = original.lines.map((line) => ({
      ...line,
      left: line.left / scale,
      right: line.right / scale,
      top: line.top / scale,
      bottom: line.bottom / scale,
    }));
    const side = (line: NoticeLine) =>
      line.left < image.width * 0.48 &&
      !/SUB[JI]ECT|[A-Z]{2,6}\s*\d{2}\s*[A-Z]{2,4}\s*\d{3}/i.test(line.text);
    const originalHeadings = originalLines.filter(
      (line) =>
        isSubjectHeading(line.text) &&
        line.left >= image.width * 0.3 &&
        !roster.lines.some(
          (candidate) =>
            isSubjectHeading(candidate.text) &&
            Math.abs(candidate.top - line.top) < image.width * 0.023,
        ),
    );
    return {
      source: file.name,
      width: image.width,
      text: original.text + "\n" + roster.text,
      lines: [
        ...roster.lines,
        ...room.lines.filter(side),
        ...originalLines.filter(side),
        ...originalHeadings,
      ],
      dividers: tableDividers(image),
    };
  } finally {
    image.close();
    canvas.width = 1;
    canvas.height = 1;
  }
}

async function readPdfText(
  page: PDFPageProxy,
  source: string,
): Promise<NoticePage | undefined> {
  const viewport = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent();
  const parts = items
    .flatMap((item) => {
      if (!("str" in item) || !item.str.trim()) return [];
      const [left, baseline] = viewport.convertToViewportPoint(
        item.transform[4],
        item.transform[5],
      );
      return [
        {
          text: item.str.trim(),
          left,
          baseline,
          height: item.height,
          right: left + item.width,
        },
      ];
    })
    .sort((a, b) => a.baseline - b.baseline || a.left - b.left);
  const rows: (typeof parts)[] = [];
  for (const part of parts) {
    const last = rows.at(-1);
    if (last && Math.abs(last[0].baseline - part.baseline) <= 2.5)
      last.push(part);
    else rows.push([part]);
  }
  const lines: NoticeLine[] = [];
  for (const row of rows) {
    for (const part of row.sort((a, b) => a.left - b.left)) {
      const last = lines.at(-1);
      if (
        last &&
        Math.abs(last.bottom - part.baseline) <= 2.5 &&
        part.left - last.right < Math.max(22, part.height * 2.4)
      ) {
        last.text += " " + part.text;
        last.right = Math.max(last.right, part.right);
      } else {
        lines.push({
          text: part.text,
          left: part.left,
          right: part.right,
          top: part.baseline - part.height,
          bottom: part.baseline,
          confidence: 100,
        });
      }
    }
  }
  const text = lines.map((line) => line.text).join("\n");
  if (
    !/\bsubject\b/i.test(text) ||
    !/\b[A-Z]{2,6}\d{2}[A-Z]{2,4}\d{3,5}\b/i.test(text)
  )
    return;
  return { source, width: viewport.width, lines, text };
}

async function pdfPages(
  getWorker: () => Promise<Worker>,
  file: File,
  available: number,
  add: (page: NoticePage) => void,
) {
  const [pdfjs, pdfWorker] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker.default;
  const loading = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    useWasm: false,
    useSystemFonts: true,
  });
  try {
    const pdf = await loading.promise;
    if (pdf.numPages > available)
      throw new Error("Import at most 16 pages for one exam sitting.");
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const source = file.name + ", page " + pageNumber;
      const digital = await readPdfText(page, source).catch(() => undefined);
      if (digital) {
        add(digital);
        page.cleanup();
        continue;
      }
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(3, 2150 / Math.max(size.width, size.height)),
      });
      const { canvas, context } = makeCanvas(viewport.width, viewport.height);
      try {
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        add(await recognize(await getWorker(), canvas, source, PSM.AUTO));
      } finally {
        page.cleanup();
        canvas.width = 1;
        canvas.height = 1;
      }
    }
  } finally {
    await loading.destroy();
  }
}

async function startOcr(
  logger: ({ status, progress }: { status: string; progress: number }) => void,
) {
  const engine = (await simd().catch(() => false)) ? simdCorePath : corePath;
  let expired = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<Worker>((resolve, reject) => {
      const failed = () => {
        expired = true;
        reject(
          new Error(
            "OCR could not start. Reload the page or enter the roster manually.",
          ),
        );
      };
      timeout = setTimeout(failed, 55_000);
      createWorker("eng", OEM.LSTM_ONLY, {
        workerPath,
        corePath: engine,
        langPath: new URL("/exam-ocr/", location.origin).href,
        workerBlobURL: false,
        logger,
        errorHandler: failed,
      }).then((worker) => {
        if (expired) void worker.terminate();
        else resolve(worker);
      }, failed);
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function scanNotices(
  files: File[],
  onProgress: (message: string) => void,
) {
  if (!files.length || files.length > maxPages)
    throw new Error("Choose one to sixteen notice files.");
  if (files.some((file) => file.size > maxFileSize))
    throw new Error("Each notice file must be 15 MB or smaller.");
  if (files.some((file) => !/\.(?:pdf|jpe?g|png|webp)$/i.test(file.name)))
    throw new Error("Choose a PDF, JPG, PNG, or WebP.");
  let activeFile = "";
  let worker: Worker | undefined;
  async function getWorker() {
    if (!worker) {
      onProgress("Loading OCR in your browser…");
      worker = await startOcr(({ status, progress }) => {
        if (status === "recognizing text")
          onProgress(
            "Reading " + activeFile + " · " + Math.round(progress * 100) + "%",
          );
      });
    }
    return worker;
  }
  try {
    const pages: NoticePage[] = [];
    for (const [index, file] of files.entries()) {
      activeFile = "file " + (index + 1) + " of " + files.length;
      onProgress("Reading " + activeFile);
      if (pages.length >= maxPages)
        throw new Error("Import at most 16 pages for one exam sitting.");
      if (/\.pdf$/i.test(file.name))
        await pdfPages(getWorker, file, maxPages - pages.length, (page) =>
          pages.push(page),
        );
      else pages.push(await imagePage(await getWorker(), file));
    }
    onProgress("Classifying room labels and subject rosters…");
    return await classifyNotice(pages);
  } finally {
    await worker?.terminate();
  }
}

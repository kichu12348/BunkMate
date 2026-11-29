import { ApiError } from "./api";
import type { NoticeJob, ScannedNotice } from "../domain/notice-import";

const imports = new WeakMap<File, string>();

async function send(
  account: string,
  signal: AbortSignal,
  id: string,
  file?: File,
): Promise<NoticeJob> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, file ? 50_000 : 190_000);
  try {
    signal.throwIfAborted();
    const response = await fetch(
      "/api/exam-seating/import" + (file ? "" : "?id=" + id),
      {
        method: file ? "POST" : "GET",
        headers: {
          "X-BunkMate-Account": account,
          ...(file
            ? {
                "Content-Type": file.type || "application/octet-stream",
                "X-Notice-Id": id,
                "X-Notice-Name": encodeURIComponent(file.name),
              }
            : {}),
        },
        body: file,
        signal: controller.signal,
        cache: "no-store",
      },
    );
    if (!response.ok) {
      const body = (await response.json().catch(() => undefined)) as
        { message?: string } | undefined;
      throw new ApiError(
        response.status,
        body?.message ?? "The notice could not be read. Try again.",
      );
    }
    return (await response.json()) as NoticeJob;
  } catch (error) {
    if (controller.signal.aborted && !signal.aborted)
      throw new Error("The notice reader took too long to respond. Try again.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

function wait(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException("Import cancelled", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, 2500);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
  });
}

async function validateFiles(files: File[]) {
  if (!files.length || files.length > 16)
    throw new Error("Choose one to sixteen notice files.");
  let pages = 0;
  for (const file of files) {
    if (!file.size || file.size > 15 * 1024 * 1024)
      throw new Error("Each notice file must be between 1 byte and 15 MB.");
    if (file.name.length > 200 || !/\.(?:pdf|jpe?g|png|webp)$/i.test(file.name))
      throw new Error(
        "Choose a PDF, JPG, PNG, or WebP with a shorter filename.",
      );
    if (/\.pdf$/i.test(file.name)) {
      const [pdfjs, worker] = await Promise.all([
        import("pdfjs-dist/legacy/build/pdf.mjs"),
        import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const task = pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        useWasm: false,
        useSystemFonts: true,
      });
      try {
        pages += (await task.promise).numPages;
      } finally {
        await task.destroy();
      }
    } else pages++;
    if (pages > 16)
      throw new Error("Import at most sixteen pages for one exam sitting.");
  }
}

export async function readPaddleNotices(
  files: File[],
  account: string,
  signal: AbortSignal,
  onProgress: (message: string) => void,
  onNotice: (notice: ScannedNotice, file: File) => void,
) {
  await validateFiles(files);
  for (const [index, file] of files.entries()) {
    signal.throwIfAborted();
    const label = "notice " + (index + 1) + " of " + files.length;
    onProgress("Uploading " + label + "…");
    const id = imports.get(file) ?? crypto.randomUUID();
    imports.set(file, id);
    let job: NoticeJob;
    try {
      job = await send(account, signal, id, file);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404)
        imports.delete(file);
      throw error;
    }
    const deadline = Date.now() + 10 * 60_000;
    let failures = 0;
    while (job.state !== "done") {
      if (Date.now() > deadline)
        throw new Error(
          "This notice is taking longer than expected. Try reading it again shortly.",
        );
      onProgress(
        (job.state === "pending" ? "Waiting to read " : "Reading ") +
          label +
          "…",
      );
      await wait(signal);
      try {
        job = await send(account, signal, id);
        failures = 0;
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.status === 404 || error.status === 422)
        )
          imports.delete(file);
        if (
          signal.aborted ||
          (error instanceof ApiError && error.status < 500) ||
          ++failures > 2
        )
          throw error;
        onProgress("Reconnecting to the notice reader…");
      }
    }
    if (!job.result)
      throw new Error("The notice reader returned an empty table. Try again.");
    signal.throwIfAborted();
    imports.delete(file);
    onNotice(job.result, file);
  }
}

/**
 * Fetches the work-log spreadsheet and hands it to the browser as a download,
 * reporting progress as the body arrives.
 *
 * The route sets `Content-Length`, but the transport streams the response
 * (chunked) and drops it, so the size is normally unknown here. When a length
 * does survive we report true byte progress; otherwise the fill eases toward
 * 90% as bytes land and completes when the body ends. Either way the reported
 * values are monotonic and never claim completion early.
 *
 * A minimum duration keeps the button's "Exporting" state legible: the file is
 * only a few kilobytes, so on a fast connection it would otherwise finish
 * before the label change is visible.
 */
const MIN_VISIBLE_MS = 550;

export async function downloadWorkLog(
  report: (progress: number) => void,
): Promise<void> {
  const started = performance.now();
  const response = await fetch("/worktime/export");
  if (!response.ok || !response.body) {
    throw new Error(`Export failed: ${response.status}`);
  }

  const total = Number(response.headers.get("content-length") ?? 0);
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let read = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    read += value.byteLength;
    report(total > 0 ? read / total : 0.9 * (1 - Math.exp(-read / 12_000)));
  }

  const filename =
    /filename="(.*?)"/.exec(
      response.headers.get("content-disposition") ?? "",
    )?.[1] ?? "work-log.xlsx";

  const remaining = MIN_VISIBLE_MS - (performance.now() - started);
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }

  const url = URL.createObjectURL(
    new Blob(chunks, {
      type: response.headers.get("content-type") ?? "application/octet-stream",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // Revoking immediately can cancel the save in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  report(1);
}

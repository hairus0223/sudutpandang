/**
 * HDMI capture cards usually deliver landscape (e.g. 1920×1080) even when the
 * kiosk TV is portrait. Rotate only when the stream is landscape on a tall viewport.
 *
 * VITE_CAMERA_ROTATE: "auto" (default) | "0" | "90" | "180" | "270"
 */

export function readCameraRotateOverride() {
  const raw = String(import.meta.env.VITE_CAMERA_ROTATE || "auto").trim().toLowerCase();
  if (raw === "auto" || raw === "") return "auto";
  const n = Number(raw);
  if (n === 0 || n === 90 || n === 180 || n === 270) return n;
  return "auto";
}

export function resolvePreviewRotateDeg({
  viewportPortrait,
  videoWidth,
  videoHeight,
  override = "auto",
}) {
  if (!viewportPortrait) return 0;

  const landscapeStream = Number(videoWidth) > Number(videoHeight);
  if (override === 0) return 0;
  if (override === 90 || override === 180 || override === 270) {
    return landscapeStream || override === 180 ? override : 0;
  }

  return landscapeStream ? 90 : 0;
}

export function previewRotateClass(rotateDeg) {
  if (rotateDeg === 90) return "preview-video--rot-90";
  if (rotateDeg === 180) return "preview-video--rot-180";
  if (rotateDeg === 270) return "preview-video--rot-270";
  return "";
}

/**
 * Map a video-intrinsic pixel through object-fit: cover and any CSS transform
 * on the video element into overlay-normalized 0–1 coordinates.
 */
export function mapVideoLocalToOverlay(video, overlayEl, localX, localY) {
  const boxW = video.offsetWidth || 1;
  const boxH = video.offsetHeight || 1;
  const vw = video.videoWidth || 1;
  const vh = video.videoHeight || 1;
  const scale = Math.max(boxW / vw, boxH / vh);
  const extraX = vw * scale - boxW;
  const extraY = vh * scale - boxH;
  const pos = parseObjectPosition(
    typeof window !== "undefined"
      ? window.getComputedStyle(video).objectPosition
      : "50% 50%"
  );
  const x = localX * scale - extraX * pos.x;
  const y = localY * scale - extraY * pos.y;

  const style = typeof window !== "undefined" ? window.getComputedStyle(video) : null;
  const matrix = new DOMMatrix(style?.transform || "none");
  const origin = parseTransformOrigin(style?.transformOrigin, boxW, boxH);
  const mapped = new DOMPoint(x - origin.x, y - origin.y).matrixTransform(matrix);

  const parent = video.offsetParent;
  const parentRect = parent?.getBoundingClientRect?.();
  const overlayRect = overlayEl.getBoundingClientRect();
  const screenX = (parentRect?.left ?? 0) + video.offsetLeft + origin.x + mapped.x;
  const screenY = (parentRect?.top ?? 0) + video.offsetTop + origin.y + mapped.y;

  return {
    x: (screenX - overlayRect.left) / Math.max(1, overlayRect.width),
    y: (screenY - overlayRect.top) / Math.max(1, overlayRect.height),
  };
}

function parseObjectPosition(value) {
  const parts = String(value || "50% 50%").trim().split(/\s+/);
  const toUnit = (token, fallback) => {
    if (!token) return fallback;
    if (token === "center") return 0.5;
    if (token === "left" || token === "top") return 0;
    if (token === "right" || token === "bottom") return 1;
    const n = parseFloat(token);
    return Number.isFinite(n) ? n / 100 : fallback;
  };
  return { x: toUnit(parts[0], 0.5), y: toUnit(parts[1], toUnit(parts[0], 0.5)) };
}

function parseTransformOrigin(value, boxW, boxH) {
  const parts = String(value || "50% 50%").trim().split(/\s+/);
  const toPx = (token, size) => {
    if (!token) return size / 2;
    if (token.endsWith("%")) return (parseFloat(token) / 100) * size;
    const n = parseFloat(token);
    return Number.isFinite(n) ? n : size / 2;
  };
  return { x: toPx(parts[0], boxW), y: toPx(parts[1], boxH) };
}

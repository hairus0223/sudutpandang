import { useCallback, useEffect, useRef, useState } from "react";
import {
  readCameraRotateOverride,
  resolvePreviewRotateDeg,
} from "../lib/cameraPreviewLayout.js";

export function useCameraPreview() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [rotateDeg, setRotateDeg] = useState(0);

  const syncRotate = useCallback(() => {
    const video = videoRef.current;
    const portrait =
      typeof window !== "undefined" && window.innerHeight >= window.innerWidth;
    setRotateDeg(
      resolvePreviewRotateDeg({
        viewportPortrait: portrait,
        videoWidth: video?.videoWidth || 0,
        videoHeight: video?.videoHeight || 0,
        override: readCameraRotateOverride(),
      })
    );
  }, []);

  const start = useCallback(async () => {
    try {
      const portrait =
        typeof window !== "undefined" && window.innerHeight >= window.innerWidth;
      const preferBuiltin =
        import.meta.env.DEV ||
        import.meta.env.VITE_PREFER_BUILTIN_CAMERA === "true";

      // Capture cards stay 16:9 landscape; portrait TVs are corrected in CSS.
      // Builtin webcams may actually deliver a tall frame.
      const baseConstraints = preferBuiltin && portrait
        ? { width: { ideal: 1080 }, height: { ideal: 1920 } }
        : { width: { ideal: 1920 }, height: { ideal: 1080 } };
      let constraints = { video: baseConstraints };

      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === "videoinput");

        const capture = preferBuiltin
          ? null
          : videoInputs.find((d) =>
              /hdmi|capture|elgato|usb video/i.test(d.label || "")
            );

        const builtin = videoInputs.find((d) =>
          /facetime|built[- ]?in|integrated|isight|webcam/i.test(d.label || "")
        );

        const selected = capture || (preferBuiltin ? builtin : null) || videoInputs[0];

        if (selected?.deviceId) {
          constraints = {
            video: { ...baseConstraints, deviceId: { exact: selected.deviceId } },
          };
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      let video = videoRef.current;
      if (!video) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        video = videoRef.current;
      }
      if (video) {
        video.srcObject = stream;
        video.addEventListener("loadedmetadata", syncRotate, { once: true });
        await video.play();
        syncRotate();
      }

      if (window.kiosk?.camera) {
        await window.kiosk.camera.connect();
      }

      setReady(true);
    } catch (err) {
      console.error("Camera preview failed", err);
      if (err && err.name === "NotReadableError") {
        alert(
          "Kamera / capture card tidak bisa diakses.\n" +
            "Pastikan tidak sedang dipakai aplikasi lain (Zoom, OBS, Imaging Edge live view)."
        );
      }
      setReady(false);
    }
  }, [syncRotate]);

  const stop = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setReady(false);
  }, []);

  useEffect(() => {
    const onMeta = () => syncRotate();
    window.addEventListener("resize", onMeta);
    window.addEventListener("orientationchange", onMeta);
    return () => {
      window.removeEventListener("resize", onMeta);
      window.removeEventListener("orientationchange", onMeta);
    };
  }, [syncRotate]);

  return { videoRef, start, stop, ready, rotateDeg };
}

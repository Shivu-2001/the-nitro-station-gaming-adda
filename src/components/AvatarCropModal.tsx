import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Crop, RefreshCw, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

interface AvatarCropModalProps {
  imageSrc: string;
  fileName?: string;
  isBusy?: boolean;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}

const VIEWPORT_SIZE = 280;
const OUTPUT_SIZE = 512;

export const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
  imageSrc,
  fileName = 'profile-photo.png',
  isBusy = false,
  onCancel,
  onConfirm,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const draggingRef = useRef<{ pointerId: number; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [cropShape, setCropShape] = useState<'rounded' | 'circle'>('rounded');
  const [isExporting, setIsExporting] = useState(false);

  const baseScale = naturalSize ? Math.max(VIEWPORT_SIZE / naturalSize.w, VIEWPORT_SIZE / naturalSize.h) : 1;

  const clampOffset = useCallback(
    (nextX: number, nextY: number, z: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const drawW = naturalSize.w * baseScale * z;
      const drawH = naturalSize.h * baseScale * z;
      const maxX = Math.max(0, (drawW - VIEWPORT_SIZE) / 2);
      const maxY = Math.max(0, (drawH - VIEWPORT_SIZE) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [naturalSize, baseScale]
  );

  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom));
  }, [zoom, clampOffset]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy && !isExporting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isBusy, isExporting, onCancel]);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const el = e.currentTarget;
    setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
    setLoadError(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleImageError = () => {
    setLoadError('Could not load this image for cropping. Please upload a JPG, PNG, or WebP photo from your device.');
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize || isBusy || isExporting) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setOffset(clampOffset(drag.origX + dx, drag.origY + dy, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current?.pointerId === e.pointerId) {
      draggingRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleSave = async () => {
    const img = imgRef.current;
    if (!img || !naturalSize) return;
    setIsExporting(true);
    setLoadError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');

      const effectiveScale = baseScale * zoom;
      const srcW = VIEWPORT_SIZE / effectiveScale;
      const srcH = VIEWPORT_SIZE / effectiveScale;
      const centerX = naturalSize.w / 2 - offset.x / effectiveScale;
      const centerY = naturalSize.h / 2 - offset.y / effectiveScale;
      const srcX = Math.max(0, Math.min(naturalSize.w - srcW, centerX - srcW / 2));
      const srcY = Math.max(0, Math.min(naturalSize.h - srcH, centerY - srcH / 2));

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', 0.92)
      );
      if (!blob) {
        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/png', 0.95)
        );
        if (!pngBlob) {
          throw new Error('Could not export cropped photo.');
        }
        const safeBase = fileName.replace(/\.[^.]+$/, '') || 'profile-photo';
        onConfirm(new File([pngBlob], `${safeBase}.png`, { type: 'image/png' }));
        return;
      }

      const safeBase = fileName.replace(/\.[^.]+$/, '') || 'profile-photo';
      onConfirm(new File([blob], `${safeBase}.webp`, { type: 'image/webp' }));
    } catch {
      setLoadError('Unable to crop this photo due to browser security restrictions. Please choose the image again from your device.');
    } finally {
      setIsExporting(false);
    }
  };

  if (typeof document === 'undefined') return null;

  const drawW = naturalSize ? naturalSize.w * baseScale * zoom : VIEWPORT_SIZE;
  const drawH = naturalSize ? naturalSize.h * baseScale * zoom : VIEWPORT_SIZE;
  const working = isBusy || isExporting;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop profile photo"
      className="fixed inset-0 z-[100000] flex items-center justify-center bg-[#060608]/88 p-4 backdrop-blur-sm"
      onClick={() => !working && onCancel()}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-white/[0.12] bg-[#121216] text-[#F8FAFC] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0C0C0E] px-4 py-3">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-[#FACC15]" />
            <h3 className="font-display text-sm font-bold text-[#F8FAFC]">Crop profile photo</h3>
          </div>
          <button
            type="button"
            disabled={working}
            onClick={onCancel}
            aria-label="Close crop dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-white/[0.06] hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Interactive Crop Frame */}
          <div className="flex flex-col items-center gap-2.5">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative overflow-hidden border border-white/[0.18] bg-[#09090B] touch-none select-none cursor-grab active:cursor-grabbing"
              style={{
                width: `${VIEWPORT_SIZE}px`,
                height: `${VIEWPORT_SIZE}px`,
                borderRadius: cropShape === 'circle' ? '9999px' : '18px',
              }}
            >
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Crop preview"
                crossOrigin="anonymous"
                draggable={false}
                onLoad={handleImageLoad}
                onError={handleImageError}
                className="pointer-events-none absolute max-w-none select-none"
                style={{
                  width: `${drawW}px`,
                  height: `${drawH}px`,
                  left: `${VIEWPORT_SIZE / 2 - drawW / 2 + offset.x}px`,
                  top: `${VIEWPORT_SIZE / 2 - drawH / 2 + offset.y}px`,
                  opacity: naturalSize && !loadError ? 1 : 0,
                }}
              />

              {/* Subtle rule-of-thirds frame lines */}
              {naturalSize && !loadError && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/15" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/15" />
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/15" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/15" />
                </div>
              )}

              {!naturalSize && !loadError && (
                <div className="flex h-full w-full items-center justify-center text-xs text-[#94A3B8]">
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin text-[#FACC15]" />
                  Loading image...
                </div>
              )}
            </div>

            <p className="text-[11px] text-[#94A3B8]">Drag to reposition, use slider to zoom.</p>
          </div>

          {loadError && (
            <div role="alert" className="rounded-xl border border-rose-500/35 bg-rose-950/50 p-2.5 text-xs text-rose-200">
              {loadError}
            </div>
          )}

          {/* Controls */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={working || !naturalSize}
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
                aria-label="Zoom out"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.12] bg-[#18181D] text-[#CBD5E1] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={1}
                max={3}
                step={0.01}
                value={zoom}
                disabled={working || !naturalSize}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="Zoom level"
                className="h-1.5 flex-1 accent-[#FACC15] cursor-pointer"
              />
              <button
                type="button"
                disabled={working || !naturalSize}
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
                aria-label="Zoom in"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.12] bg-[#18181D] text-[#CBD5E1] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <span className="w-10 text-right font-mono text-[11px] tabular-nums text-[#CBD5E1]">
                {zoom.toFixed(1)}x
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-lg border border-white/[0.10] bg-[#0C0C0E] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCropShape('rounded')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    cropShape === 'rounded' ? 'bg-[#202026] text-white' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Square
                </button>
                <button
                  type="button"
                  onClick={() => setCropShape('circle')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    cropShape === 'circle' ? 'bg-[#202026] text-white' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Circle
                </button>
              </div>

              <button
                type="button"
                disabled={working || !naturalSize}
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.10] bg-[#18181D] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] pt-3">
            <button
              type="button"
              disabled={working}
              onClick={onCancel}
              className="rounded-lg border border-white/[0.12] bg-[#18181D] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-white disabled:opacity-40 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={working || !naturalSize || Boolean(loadError)}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FACC15] px-4 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#EAB308] disabled:opacity-50 cursor-pointer"
            >
              {working ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
              )}
              <span>{working ? 'Saving...' : 'Save photo'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

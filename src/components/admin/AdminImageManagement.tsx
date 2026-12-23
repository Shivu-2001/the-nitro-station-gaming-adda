import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Image,
  Upload,
  RefreshCw,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Search,
  X,
  FileImage,
  Sparkles,
  Layers,
  Gamepad2,
  Coffee,
  Calendar,
  Home,
  Store,
  ShieldCheck,
  Minimize2,
} from 'lucide-react';
import { LosslessCompressionMode, SiteImage, User } from '../../../shared/types';
import { api, adminApi } from '../../services/api';
import { AdminGallerySkeleton } from '../ui/skeleton';
import {
  EXPERIENCE_ART,
  HERO_ART,
  STORE_GALLERY_FRAMES,
} from '../../gaming/catalog';

interface AdminImageManagementProps {
  currentUser: User;
}

const ALLOWED_RASTER_EXT_REGEX = /\.(png|jpe?g|webp|gif|bmp|tiff?|avif|heic|heif|jfif)$/i;
const BLOCKED_EXT_REGEX = /\.(svg|svgz|html?|xhtml|xml|js|mjs|cjs|ts|pdf|zip|rar|7z|tar|gz|exe|sh|bat|doc|docx|xls|xlsx|ppt|pptx|txt|csv|json|mp4|mov|mp3)$/i;
const MAX_UPLOAD_MB = 25;

function formatDateDDMMYYYY(dateInput?: string): string {
  if (!dateInput) return '—';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function resolveBuiltinPreview(img: SiteImage): string {
  if (img.isCustomUploaded && img.imageUrl) {
    return img.imageUrl;
  }
  const key = (img.itemId || img.id || '').toLowerCase();
  if (key === 'hero-desktop' || img.id === 'img_home_hero') return HERO_ART.desktop;
  if (key === 'hero-mobile' || img.id === 'img_home_hero_mobile') return HERO_ART.mobile;
  if (key === 'exp_ps5' || img.id === 'img_exp_ps5') return EXPERIENCE_ART.ps5;
  if (key === 'exp_racing_sim' || img.id === 'img_exp_racing') return EXPERIENCE_ART.racing;
  if (key === 'exp_vr' || img.id === 'img_exp_vr') return EXPERIENCE_ART.vr;

  const storeFrame = STORE_GALLERY_FRAMES.find((f) => f.id === key);
  if (storeFrame) return storeFrame.image;

  return img.imageUrl || img.defaultImageUrl || '';
}

const CHECKERBOARD_CLASS =
  'bg-[#0D1322] [background-image:linear-gradient(45deg,rgba(255,255,255,0.06)_25%,transparent_25%),linear-gradient(-45deg,rgba(255,255,255,0.06)_25%,transparent_25%),linear-gradient(45deg,transparent_75%,rgba(255,255,255,0.06)_75%),linear-gradient(-45deg,transparent_75%,rgba(255,255,255,0.06)_75%)] [background-size:16px_16px] [background-position:0_0,0_8px,8px_-8px,-8px_0]';

export const AdminImageManagement: React.FC<AdminImageManagementProps> = () => {
  const [images, setSiteImages] = useState<SiteImage[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);

  // Modern Lossless Image Upload Modal State
  const [activeModalImage, setActiveModalImage] = useState<SiteImage | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [previewDimensions, setPreviewDimensions] = useState<{ w: number; h: number } | null>(null);
  const [compressionMode, setCompressionMode] = useState<LosslessCompressionMode>('auto');
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lock background scroll while Replace Image modal is open
  useEffect(() => {
    if (!activeModalImage) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [activeModalImage]);

  // Revoke object URL on unmount / change
  useEffect(() => {
    return () => {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
      }
    };
  }, [previewObjectUrl]);

  const fetchImages = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.getSiteImages();
      setSiteImages(data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch site images.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchImages();
  }, [fetchImages]);

  const closeModal = () => {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
    }
    setActiveModalImage(null);
    setSelectedFile(null);
    setPreviewObjectUrl(null);
    setPreviewDimensions(null);
    setModalError(null);
    setIsDragging(false);
  };

  const validateAndStageFile = (file: File | undefined | null) => {
    setModalError(null);
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const mime = (file.type || '').toLowerCase();

    // Strict client-side gate: block SVGs and all non-image files immediately
    if (
      mime === 'image/svg+xml' ||
      BLOCKED_EXT_REGEX.test(lowerName) ||
      (!mime.startsWith('image/') && !ALLOWED_RASTER_EXT_REGEX.test(lowerName))
    ) {
      setSelectedFile(null);
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      setPreviewObjectUrl(null);
      setPreviewDimensions(null);
      setModalError(
        'Blocked: Only real image files (PNG, JPG, WebP, GIF, BMP, TIFF, AVIF) are allowed. Non-image files and SVGs cannot be uploaded.'
      );
      return;
    }

    const sizeMb = file.size / (1024 * 1024);
    if (sizeMb > MAX_UPLOAD_MB) {
      setModalError(`File size (${sizeMb.toFixed(1)} MB) exceeds the ${MAX_UPLOAD_MB} MB limit.`);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const probeImg = new window.Image();
    probeImg.onload = () => {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
      }
      setSelectedFile(file);
      setPreviewObjectUrl(objectUrl);
      setPreviewDimensions({ w: probeImg.naturalWidth, h: probeImg.naturalHeight });
    };
    probeImg.onerror = () => {
      // Some TIFF/AVIF files may not decode in all browsers yet but still decode natively on server sharp
      if (/\.(tiff?|avif|heic|heif)$/i.test(lowerName)) {
        if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
        setSelectedFile(file);
        setPreviewObjectUrl(objectUrl);
        setPreviewDimensions(null);
      } else {
        URL.revokeObjectURL(objectUrl);
        setSelectedFile(null);
        setPreviewObjectUrl(null);
        setPreviewDimensions(null);
        setModalError(
          'This file does not appear to be a valid image. Only genuine image files are allowed.'
        );
      }
    };
    probeImg.src = objectUrl;
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    validateAndStageFile(e.target.files?.[0]);
    if (e.target) e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    validateAndStageFile(e.dataTransfer.files?.[0]);
  };

  const handleSaveImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModalImage) return;

    if (!selectedFile) {
      setModalError('Select an image file to optimize and publish.');
      return;
    }

    setIsSaving(true);
    setModalError(null);
    try {
      const saved = await adminApi.uploadSiteImage(selectedFile, {
        id: activeModalImage.id,
        category: activeModalImage.category,
        itemType: activeModalImage.itemType,
        itemId: activeModalImage.itemId,
        title: activeModalImage.title,
        compressionMode,
      });

      const savedFmt = (saved.outputFormat || 'webp').toUpperCase();
      const origLabel = formatBytes(saved.originalSizeBytes);
      const outLabel = formatBytes(saved.savedSizeBytes);
      const pctLabel =
        typeof saved.savingsPercent === 'number' && saved.savingsPercent > 0
          ? ` (${saved.savingsPercent}% smaller, 100% lossless)`
          : ' (100% lossless verified)';

      setActionSuccess(
        `Published ${activeModalImage.title} as ${savedFmt}: ${origLabel} → ${outLabel}${pctLabel}. Live website updated automatically.`
      );
      setTimeout(() => setActionSuccess(null), 7000);
      closeModal();
      fetchImages();
    } catch (err: any) {
      setModalError(err.message || 'Failed to optimize and save image.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetImage = async (id: string, title: string) => {
    try {
      await adminApi.resetSiteImage(id);
      setConfirmResetId(null);
      setActionSuccess(`Restored default artwork for "${title}" on the live website.`);
      setTimeout(() => setActionSuccess(null), 5000);
      fetchImages();
    } catch (err: any) {
      setError(err.message || 'Failed to restore default image.');
    }
  };

  const filteredImages = images.filter((img) => {
    const matchesCategory = selectedCategory === 'ALL' || img.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      img.title.toLowerCase().includes(q) ||
      (img.itemId && img.itemId.toLowerCase().includes(q)) ||
      (img.category && img.category.toLowerCase().includes(q));
    return matchesCategory && matchesSearch;
  });

  const customCount = images.filter((i) => i.isCustomUploaded).length;
  const totalBytesSaved = images.reduce((acc, img) => {
    if (
      img.isCustomUploaded &&
      img.originalSizeBytes &&
      img.savedSizeBytes &&
      img.originalSizeBytes > img.savedSizeBytes
    ) {
      return acc + (img.originalSizeBytes - img.savedSizeBytes);
    }
    return acc;
  }, 0);

  const categoryIcons: Record<string, any> = {
    HOME: Home,
    EXPERIENCE: Layers,
    STORE: Store,
    GAME: Gamepad2,
    SNACK: Coffee,
    EVENT: Calendar,
    OTHER: Sparkles,
  };

  return (
    <div className="space-y-6 text-left">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-[20px] font-semibold text-[#171717] tracking-[-0.02em]">
            Site images & lossless studio
          </h1>
          <p className="text-[13px] text-[#737373] mt-0.5 max-w-2xl">
            Upload any image format (PNG, JPG, WebP, GIF, BMP, TIFF, AVIF). Every image is optimized with{' '}
            <strong className="font-medium text-[#171717]">100% lossless size reduction</strong> (zero quality loss, never larger than the original, preserving transparent PNG alpha) and syncs automatically to the borderless main website.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchImages}
            className="h-9 px-3.5 rounded-lg bg-white hover:bg-[#f4f4f5] border border-neutral-900/[0.10] text-[13px] font-medium text-[#525252] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Concise Lossless Pipeline Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-neutral-900/[0.08] px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#f4f4f5] flex items-center justify-center text-[#171717] shrink-0">
            <Minimize2 className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#737373]">Compression guarantee</p>
            <p className="text-[13px] font-semibold text-[#171717] truncate">
              100% Lossless (All Image Formats)
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-neutral-900/[0.08] px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#f4f4f5] flex items-center justify-center text-[#171717] shrink-0">
            <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#737373]">Upload protection</p>
            <p className="text-[13px] font-semibold text-[#171717] truncate">
              Images only (non-images blocked)
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-neutral-900/[0.08] px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#f4f4f5] flex items-center justify-center text-[#171717] shrink-0">
            <Image className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-[#737373]">Custom live uploads</p>
            <p className="text-[13px] font-semibold text-[#171717] tabular-nums truncate">
              {customCount} active{totalBytesSaved > 0 ? ` · ${formatBytes(totalBytesSaved)} saved` : ''}
            </p>
          </div>
        </div>
      </div>

      {actionSuccess && (
        <div className="px-4 py-3 rounded-lg bg-[#16a34a]/[0.07] border border-[#16a34a]/20 text-[#15803d] text-[13px] font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>{actionSuccess}</span>
        </div>
      )}

      {error && (
        <div className="px-4 py-3 rounded-lg bg-[#dc2626]/[0.06] border border-[#dc2626]/20 text-[#b91c1c] text-[13px] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {/* Category Tabs & Search */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {['ALL', 'HOME', 'EXPERIENCE', 'STORE', 'GAME', 'SNACK', 'EVENT', 'OTHER'].map((cat) => {
            const Icon = categoryIcons[cat] || Image;
            const active = selectedCategory === cat;
            const label =
              cat === 'ALL'
                ? 'All'
                : cat === 'STORE'
                  ? 'Real Store'
                  : cat.charAt(0) + cat.slice(1).toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`h-8 px-3 rounded-lg text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FACC15] text-[#0F172A] font-semibold'
                    : 'bg-white text-[#525252] hover:text-[#171717] hover:bg-[#f4f4f5] border border-neutral-900/[0.08]'
                }`}
              >
                {cat !== 'ALL' && <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />}
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[240px]">
          <Search className="w-3.5 h-3.5 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search game, experience, store, or ID…"
            className="w-full h-9 bg-white border border-neutral-900/[0.10] rounded-lg pl-8 pr-3 text-[12px] text-[#171717] placeholder:text-[#737373] focus:outline-none focus:border-[#EAB308]/40"
          />
        </div>
      </div>

      {/* Images Grid */}
      {isLoading ? (
        <AdminGallerySkeleton count={8} />
      ) : filteredImages.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-xl border border-dashed border-neutral-900/[0.14] space-y-2">
          <FileImage className="w-8 h-8 text-[#a3a3a3] mx-auto" strokeWidth={1.5} />
          <p className="text-[14px] font-medium text-[#171717]">No image slots found</p>
          <p className="text-[12px] text-[#737373]">Try selecting another category or clearing your search.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredImages.map((img) => {
            const Icon = categoryIcons[img.category] || Image;
            const confirmingReset = confirmResetId === img.id;
            const previewSrc = resolveBuiltinPreview(img);
            const hasSavings =
              img.isCustomUploaded &&
              img.originalSizeBytes &&
              img.savedSizeBytes;

            return (
              <div
                key={img.id}
                className="rounded-xl bg-white border border-neutral-900/[0.08] hover:border-neutral-900/[0.16] p-3.5 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1 font-mono text-[#525252]">
                      <Icon className="w-3 h-3 text-[#737373]" strokeWidth={1.75} />
                      {img.category === 'STORE' ? 'Real Store' : img.category}
                    </span>

                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#525252]">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          img.isCustomUploaded ? 'bg-[#16a34a]' : 'bg-[#a3a3a3]'
                        }`}
                      />
                      {img.isCustomUploaded ? 'Custom Live' : 'Default'}
                    </span>
                  </div>

                  {/* Transparency checkerboard preview so transparent PNG edges are crystal clear */}
                  <div
                    className={`relative aspect-[16/10] w-full rounded-lg overflow-hidden flex items-center justify-center p-1.5 ${CHECKERBOARD_CLASS}`}
                  >
                    {previewSrc ? (
                      <img
                        src={previewSrc}
                        alt={img.title}
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[11px] text-slate-400 font-mono">No artwork</span>
                    )}

                    {img.isCustomUploaded && img.outputFormat && (
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-[#FACC15]">
                        {img.outputFormat.toUpperCase()} · 100% lossless
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-semibold text-[13px] text-[#171717] line-clamp-1">
                      {img.title}
                    </h3>

                    {hasSavings ? (
                      <div className="text-[11px] font-mono text-[#15803d] tabular-nums space-y-0.5">
                        <p>
                          {formatBytes(img.originalSizeBytes)} → {formatBytes(img.savedSizeBytes)}
                          {typeof img.savingsPercent === 'number' && img.savingsPercent > 0
                            ? ` (-${img.savingsPercent}%)`
                            : ''}
                        </p>
                        {img.width && img.height && (
                          <p className="text-[#737373]">
                            {img.width}×{img.height}px{img.hasAlpha ? ' · Alpha' : ''} · {formatDateDDMMYYYY(img.updatedAt)}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] font-mono text-[#737373] truncate">
                        {img.itemId || img.id}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-neutral-900/[0.07] flex items-center justify-between gap-2 text-[12px]">
                  {confirmingReset ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleResetImage(img.id, img.title)}
                        className="flex-1 h-8 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white font-medium cursor-pointer"
                      >
                        Reset default
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetId(null)}
                        className="h-8 px-2.5 rounded-lg bg-[#f4f4f5] text-[#525252] font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModalImage(img);
                          setSelectedFile(null);
                          setPreviewObjectUrl(null);
                          setPreviewDimensions(null);
                          setCompressionMode(img.compressionMode || 'auto');
                          setModalError(null);
                        }}
                        className="flex-1 h-8 px-3 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-[#0F172A] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{img.isCustomUploaded ? 'Replace PNG' : 'Upload image'}</span>
                      </button>

                      {img.isCustomUploaded && (
                        <button
                          type="button"
                          onClick={() => setConfirmResetId(img.id)}
                          title="Reset to default artwork"
                          className="w-8 h-8 rounded-lg bg-white hover:bg-[#dc2626]/[0.06] text-[#737373] hover:text-[#b91c1c] border border-neutral-900/[0.10] flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modern 100% Lossless Upload Modal */}
      {activeModalImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Upload lossless image for ${activeModalImage.title}`}
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto overscroll-contain"
        >
          <div
            className="fixed inset-0 bg-neutral-950/50 backdrop-blur-[2px]"
            onClick={closeModal}
          />

          <div className="relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto overscroll-contain rounded-xl bg-white border border-neutral-900/[0.10] p-5 space-y-5 shadow-xl text-left">
            <div className="flex items-center justify-between border-b border-neutral-900/[0.08] pb-3.5">
              <div>
                <h3 className="text-[15px] font-semibold text-[#171717]">
                  Upload & save losslessly
                </h3>
                <p className="text-[12px] text-[#737373] mt-0.5">{activeModalImage.title}</p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#737373] hover:text-[#171717] hover:bg-[#f4f4f5] cursor-pointer transition-colors"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {modalError && (
              <div className="px-3.5 py-2.5 rounded-lg bg-[#dc2626]/[0.06] border border-[#dc2626]/20 text-[#b91c1c] text-[12px] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveImage} className="space-y-4">
              {/* Side-by-side transparency checkerboard preview */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-[#737373] block">
                    Current on website
                  </span>
                  <div
                    className={`aspect-[16/10] w-full rounded-lg overflow-hidden flex items-center justify-center p-2 ${CHECKERBOARD_CLASS}`}
                  >
                    {resolveBuiltinPreview(activeModalImage) ? (
                      <img
                        src={resolveBuiltinPreview(activeModalImage)}
                        alt="Current artwork"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[11px] text-slate-400">No artwork</span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-[#b45309] block">
                    New replacement (transparent preview)
                  </span>
                  <div
                    className={`aspect-[16/10] w-full rounded-lg overflow-hidden flex items-center justify-center p-2 ${CHECKERBOARD_CLASS}`}
                  >
                    {previewObjectUrl ? (
                      <img
                        src={previewObjectUrl}
                        alt="New preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[11px] text-slate-400">Drop or choose image</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Drag-and-Drop Image-Only Picker */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`w-full min-w-0 overflow-hidden rounded-xl border-2 border-dashed p-4 sm:p-5 text-center cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-[#EAB308] bg-[#FACC15]/10'
                    : 'border-neutral-900/[0.14] bg-[#fafafa] hover:border-neutral-900/[0.28]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/tiff,image/avif,.png,.jpg,.jpeg,.webp,.gif,.bmp,.tif,.tiff,.avif"
                  onChange={handleFileInputChange}
                  className="hidden"
                />
                <Upload className="w-6 h-6 text-[#525252] mx-auto mb-2" strokeWidth={1.75} />
                <p className="text-[13px] font-medium text-[#171717]">
                  Drop any image here, or click to browse
                </p>
                <p className="text-[11px] text-[#737373] mt-1">
                  Accepts PNG, JPG, WebP, GIF, BMP, TIFF, AVIF up to 25 MB. Non-images & SVGs are blocked.
                </p>

                {selectedFile && (
                  <div className="mt-3 flex w-full max-w-full min-w-0 items-center gap-2 rounded-lg bg-[#16a34a]/[0.08] px-3 py-2 text-left text-[11px] font-mono tabular-nums text-[#15803d]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold" title={selectedFile.name}>
                        {selectedFile.name}
                      </p>
                      <p className="text-[11px] opacity-85">
                        {formatBytes(selectedFile.size)}
                        {previewDimensions ? ` · ${previewDimensions.w}×${previewDimensions.h}px` : ''}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* 100% Lossless Saving Format Selector */}
              <div className="space-y-2">
                <label className="block text-[12px] font-medium text-[#171717]">
                  Modern lossless save format (zero quality loss)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'auto',
                        title: 'Auto smallest lossless',
                        desc: 'Smallest 100% lossless output (all formats)',
                      },
                      {
                        id: 'webp',
                        title: 'Lossless WebP',
                        desc: 'Bit-exact modern web format',
                      },
                      {
                        id: 'png',
                        title: 'Lossless PNG',
                        desc: 'Max Level-9 PNG, zero loss',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = compressionMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCompressionMode(opt.id)}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#0F172A] bg-[#0F172A] text-white'
                            : 'border-neutral-900/[0.10] bg-white text-[#171717] hover:bg-[#f4f4f5]'
                        }`}
                      >
                        <p className="text-[12px] font-semibold">{opt.title}</p>
                        <p
                          className={`text-[10.5px] mt-0.5 ${
                            active ? 'text-slate-300' : 'text-[#737373]'
                          }`}
                        >
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#737373]">
                  Works for PNG, JPG, WebP, GIF, BMP, TIFF, and AVIF: preserves 100% of original quality and transparent alpha while stripping extra camera metadata and saving the smallest lossless file. Updates the main website live with zero reload.
                </p>
              </div>

              <div className="pt-3 border-t border-neutral-900/[0.08] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="h-9 px-4 rounded-lg text-[13px] font-medium text-[#525252] hover:text-[#171717] hover:bg-[#f4f4f5] border border-neutral-900/[0.10] cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSaving || !selectedFile}
                  className="h-9 px-4 rounded-lg text-[13px] font-semibold text-[#0F172A] bg-[#FACC15] hover:bg-[#EAB308] flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isSaving ? 'Compressing losslessly…' : 'Compress & publish live'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

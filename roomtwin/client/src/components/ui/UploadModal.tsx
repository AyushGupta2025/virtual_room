import { useRef, useState } from 'react';
import {
  ArrowsClockwise,
  Image as ImageIcon,
  Sparkle,
  Trash,
  UploadSimple,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { RoomDimensions } from '../../types/scene';

export interface SelectedPhotoItem {
  id: string;
  file: File;
  previewUrl: string;
}

interface UploadModalProps {
  isOpen: boolean;
  initialDimensions: RoomDimensions;
  photos: SelectedPhotoItem[];
  isAnalyzing: boolean;
  error: string | null;
  errorCode?: string | null;
  providerConfigured: boolean;
  onClose: () => void;
  onPhotosChange: (photos: SelectedPhotoItem[]) => void;
  onAnalyze: (dimensions: RoomDimensions, allowDemoFallback?: boolean) => void;
}

export function UploadModal({
  isOpen,
  initialDimensions,
  photos,
  isAnalyzing,
  error,
  errorCode,
  providerConfigured,
  onClose,
  onPhotosChange,
  onAnalyze,
}: UploadModalProps) {
  const [dimensions, setDimensions] = useState<RoomDimensions>(initialDimensions);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAddFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const added: SelectedPhotoItem[] = Array.from(fileList)
      .filter((f) => f.type.startsWith('image/'))
      .map((file) => ({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));

    if (added.length > 0) {
      onPhotosChange([...photos, ...added].slice(0, 12));
    }
  };

  const handleRemovePhoto = (id: string) => {
    const target = photos.find((p) => p.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    onPhotosChange(photos.filter((p) => p.id !== id));
  };

  const handleReplaceFile = (fileList: FileList | null) => {
    if (!fileList || !fileList[0] || !replaceTargetId) return;
    const file = fileList[0];
    onPhotosChange(
      photos.map((item) => {
        if (item.id !== replaceTargetId) return item;
        URL.revokeObjectURL(item.previewUrl);
        return {
          id: `${file.name}-${Date.now()}`,
          file,
          previewUrl: URL.createObjectURL(file),
        };
      })
    );
    setReplaceTargetId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#12171f] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">Reconstruct Your Room</h2>
            <p className="text-xs text-slate-400">
              Upload multiple angles of the same bedroom. Clutter is automatically excluded.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isAnalyzing}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Room Dimensions */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Room Dimensions (Feet)
            </label>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <span className="mb-1 block text-[11px] text-slate-400">Length (X-axis)</span>
                <input
                  type="number"
                  min={6}
                  max={50}
                  step={0.5}
                  value={dimensions.length}
                  onChange={(e) =>
                    setDimensions((d) => ({ ...d, length: Number(e.target.value) || 14 }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <span className="mb-1 block text-[11px] text-slate-400">Width (Z-axis)</span>
                <input
                  type="number"
                  min={6}
                  max={50}
                  step={0.5}
                  value={dimensions.width}
                  onChange={(e) =>
                    setDimensions((d) => ({ ...d, width: Number(e.target.value) || 12 }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <span className="mb-1 block text-[11px] text-slate-400">Height (Y-axis)</span>
                <input
                  type="number"
                  min={7}
                  max={20}
                  step={0.5}
                  value={dimensions.height}
                  onChange={(e) =>
                    setDimensions((d) => ({ ...d, height: Number(e.target.value) || 10 }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-white focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>
            <p className="mt-1.5 font-mono text-[11px] text-slate-400">
              Floor area: {(dimensions.length * dimensions.width).toFixed(0)} sq ft · Volume:{' '}
              {(dimensions.length * dimensions.width * dimensions.height).toLocaleString()} cu ft
            </p>
          </div>

          {/* Photo Dropzone */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Bedroom Photographs ({photos.length}/12)
              </label>
              {photos.length > 0 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-medium text-teal-400 hover:text-teal-300"
                >
                  + Add more photos
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => handleAddFiles(e.target.files)}
            />
            <input
              ref={replaceInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleReplaceFile(e.target.files)}
            />

            {photos.length === 0 ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleAddFiles(e.dataTransfer.files);
                }}
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-900/50 px-6 py-10 text-center transition hover:border-teal-500/60 hover:bg-slate-900"
              >
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-teal-500/10 text-teal-400">
                  <UploadSimple size={22} weight="bold" />
                </div>
                <p className="text-sm font-medium text-slate-200">
                  Drop all 7 room photographs here, or click to browse
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  PNG, JPG, WEBP — multiple overlapping angles improve spatial accuracy
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {photos.map((item, idx) => (
                  <div
                    key={item.id}
                    className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-slate-700 bg-slate-900"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/40 to-transparent p-1.5">
                      <span className="truncate font-mono text-[10px] text-slate-200">
                        #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setReplaceTargetId(item.id);
                            replaceInputRef.current?.click();
                          }}
                          title="Replace photo"
                          className="rounded bg-slate-800/90 p-1 text-slate-200 hover:bg-teal-600"
                        >
                          <ArrowsClockwise size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(item.id)}
                          title="Remove photo"
                          className="rounded bg-slate-800/90 p-1 text-rose-300 hover:bg-rose-600 hover:text-white"
                        >
                          <Trash size={11} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Provider / Error feedback */}
          {!providerConfigured && !error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-950/40 p-3 text-xs text-amber-200">
              <WarningCircle size={17} weight="fill" className="mt-0.5 shrink-0 text-amber-400" />
              <div>
                <p className="font-semibold">Backend AI API Key Not Configured</p>
                <p className="mt-0.5 text-amber-200/80">
                  Add <code className="font-mono">GEMINI_API_KEY</code>,{' '}
                  <code className="font-mono">OPENAI_API_KEY</code>, or{' '}
                  <code className="font-mono">ANTHROPIC_API_KEY</code> to{' '}
                  <code className="font-mono">roomtwin/.env</code> for live multi-photo AI
                  reconstruction, or click <strong>Load Demo Preset</strong> below to explore the
                  calibrated sample room.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
              <WarningCircle size={17} weight="fill" className="mt-0.5 shrink-0 text-rose-400" />
              <div className="flex-1">
                <p className="font-semibold">Analysis Error</p>
                <p className="mt-0.5 text-rose-200/90">{error}</p>
                {errorCode === 'NO_AI_CREDENTIALS' && (
                  <button
                    type="button"
                    onClick={() => onAnalyze(dimensions, true)}
                    className="mt-2 rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    Load Calibrated Demo Preset Instead
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#0e131a] px-5 py-3.5">
          <button
            type="button"
            onClick={() => onAnalyze(dimensions, true)}
            disabled={isAnalyzing}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            <ImageIcon size={15} />
            <span>Load Demo Preset</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isAnalyzing}
              className="rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:text-white disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isAnalyzing || photos.length === 0}
              onClick={() => onAnalyze(dimensions, false)}
              className="flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Sparkle size={15} weight="bold" className={isAnalyzing ? 'animate-pulse' : ''} />
              <span>{isAnalyzing ? 'Analyzing Room Photos...' : 'Analyze Room'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

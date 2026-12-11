import { Sparkle, CheckCircle, WarningCircle, ListChecks } from '@phosphor-icons/react';
import { RoomScene } from '../../types/scene';

interface StatusBannerProps {
  scene: RoomScene;
  onOpenSettings: () => void;
}

export function StatusBanner({ scene, onOpenSettings }: StatusBannerProps) {
  const { length, width, height } = scene.architecture.dimensions;
  const area = Math.round(length * width);
  const volume = Math.round(length * width * height);

  const isDemo = scene.source === 'demo_preset';
  const isAI = scene.source === 'ai_reconstructed';

  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-2">
      <div
        className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium shadow-lg backdrop-blur-md ${
          isAI
            ? 'border-teal-500/40 bg-teal-950/80 text-teal-200'
            : isDemo
            ? 'border-amber-500/40 bg-amber-950/75 text-amber-200'
            : 'border-slate-700 bg-slate-900/85 text-slate-200'
        }`}
      >
        {isAI ? (
          <>
            <CheckCircle size={14} weight="fill" className="text-teal-400" />
            <span>
              AI Reconstructed ({scene.providerInfo?.provider} · {scene.providerInfo?.imageCount || 0}{' '}
              photos)
            </span>
          </>
        ) : isDemo ? (
          <>
            <WarningCircle size={14} weight="fill" className="text-amber-400" />
            <span>Demo Preset (Sample Calibrated Layout)</span>
          </>
        ) : (
          <>
            <Sparkle size={14} weight="fill" className="text-sky-400" />
            <span>Custom Edited Scene</span>
          </>
        )}
      </div>

      <div className="rounded-lg border border-slate-800 bg-[#11161d]/85 px-3 py-1.5 font-mono text-[11px] text-slate-300 backdrop-blur-md">
        {length} × {width} × {height} ft · {area} sq ft · {volume.toLocaleString()} cu ft
      </div>

      {scene.excludedClutter.length > 0 && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#11161d]/85 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 backdrop-blur-md transition hover:border-slate-700 hover:text-white"
        >
          <ListChecks size={13} className="text-teal-400" />
          <span>{scene.excludedClutter.length} clutter items excluded</span>
        </button>
      )}
    </div>
  );
}

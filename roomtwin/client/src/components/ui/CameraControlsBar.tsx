import { ArrowsOutSimple, Compass, Eye, EyeSlash, SquaresFour } from '@phosphor-icons/react';
import { CameraPreset, CutawayMode } from '../../types/scene';

interface CameraControlsBarProps {
  cutawayMode: CutawayMode;
  showCeiling: boolean;
  onSelectPreset: (preset: CameraPreset) => void;
  onCycleCutaway: () => void;
  onToggleCeiling: () => void;
}

const PRESETS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'isometric', label: 'Isometric' },
  { id: 'top', label: 'Top' },
  { id: 'desk', label: 'Desk' },
  { id: 'bed', label: 'Bed & Teal Wall' },
  { id: 'shelves', label: 'Shelves & AC' },
];

export function CameraControlsBar({
  cutawayMode,
  showCeiling,
  onSelectPreset,
  onCycleCutaway,
  onToggleCeiling,
}: CameraControlsBarProps) {
  const cutawayLabel =
    cutawayMode === 'auto'
      ? 'Auto Cutaway'
      : cutawayMode === 'open_front'
      ? 'Open Front'
      : 'Full Walls';

  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-[#11161d]/90 px-2.5 py-1.5 shadow-xl backdrop-blur-md">
      <div className="flex items-center gap-1 pr-1 text-[11px] font-medium text-slate-400">
        <Compass size={14} className="text-teal-400" />
        <span className="hidden md:inline">View</span>
      </div>

      {PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onSelectPreset(p.id)}
          className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white active:scale-[0.98]"
        >
          {p.label}
        </button>
      ))}

      <div className="mx-1 h-4 w-px bg-slate-800" />

      <button
        type="button"
        onClick={onCycleCutaway}
        title="Switch wall cutaway mode"
        className="flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
      >
        <SquaresFour size={13} className="text-teal-400" />
        <span>{cutawayLabel}</span>
      </button>

      <button
        type="button"
        onClick={onToggleCeiling}
        title="Toggle blue-and-white false ceiling slab"
        className="flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
      >
        {showCeiling ? (
          <Eye size={13} className="text-sky-400" />
        ) : (
          <EyeSlash size={13} className="text-slate-400" />
        )}
        <span>{showCeiling ? 'Ceiling On' : 'Ceiling Cutaway'}</span>
      </button>

      <button
        type="button"
        onClick={() => onSelectPreset('isometric')}
        title="Reset camera to default isometric diorama"
        className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 transition hover:bg-slate-800 hover:text-white"
      >
        <ArrowsOutSimple size={13} />
        <span className="hidden sm:inline">Reset</span>
      </button>
    </div>
  );
}

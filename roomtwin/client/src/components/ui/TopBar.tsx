import {
  ArrowsClockwise,
  Books,
  CalendarCheck,
  Cube,
  CurrencyInr,
  Eye,
  FloppyDisk,
  GearSix,
  Newspaper,
  PencilSimple,
  Pulse,
  Robot,
  UploadSimple,
} from '@phosphor-icons/react';
import { EditorMode } from '../../types/scene';
import { AppSectionView } from '../../types/agents';

interface TopBarProps {
  roomName: string;
  mode: EditorMode;
  activeSection: AppSectionView;
  hasUnsavedChanges: boolean;
  isRegenerating: boolean;
  pendingApprovalCount: number;
  onModeChange: (mode: EditorMode) => void;
  onSectionChange: (section: AppSectionView) => void;
  onOpenUpload: () => void;
  onRegenerate: () => void;
  onSave: () => void;
  onOpenSettings: () => void;
}

const NAV_ITEMS: Array<{ id: AppSectionView; label: string; Icon: typeof Cube }> = [
  { id: 'room', label: 'My Room', Icon: Cube },
  { id: 'agents', label: 'Agents', Icon: Robot },
  { id: 'tasks', label: 'Tasks', Icon: CalendarCheck },
  { id: 'finance', label: 'Finance', Icon: CurrencyInr },
  { id: 'knowledge', label: 'Knowledge', Icon: Books },
  { id: 'news', label: 'AI News', Icon: Newspaper },
  { id: 'activity', label: 'Activity', Icon: Pulse },
];

export function TopBar({
  roomName,
  mode,
  activeSection,
  hasUnsavedChanges,
  isRegenerating,
  pendingApprovalCount,
  onModeChange,
  onSectionChange,
  onOpenUpload,
  onRegenerate,
  onSave,
  onOpenSettings,
}: TopBarProps) {
  return (
    <header className="pointer-events-auto flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-[#11161d]/95 px-3 backdrop-blur-md">
      {/* Brand & Room Title */}
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500/15 text-teal-400 ring-1 ring-teal-500/30">
          <Cube size={18} weight="duotone" />
        </div>
        <div className="hidden items-baseline gap-1.5 xl:flex">
          <span className="text-sm font-semibold tracking-tight text-slate-100">RoomTwin</span>
          <span className="text-slate-600">/</span>
          <span className="text-xs font-medium text-slate-300">{roomName}</span>
        </div>
      </div>

      {/* Global Navigation */}
      <nav className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-900/90 p-1 ring-1 ring-slate-800">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSectionChange(id)}
              className={`relative flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                active
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <Icon size={13} weight={active ? 'bold' : 'regular'} />
              <span>{label}</span>
              {id === 'activity' && pendingApprovalCount > 0 && (
                <span className="ml-0.5 rounded-full bg-orange-500 px-1 text-[9px] font-bold text-slate-950">
                  {pendingApprovalCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Mode Switcher + Room Actions */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div className="hidden items-center rounded-lg bg-slate-900/90 p-0.5 ring-1 ring-slate-800 lg:flex">
          <button
            type="button"
            onClick={() => onModeChange('normal')}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              mode === 'normal'
                ? 'bg-slate-700 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye size={13} weight="bold" />
            <span>Explore</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('edit')}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              mode === 'edit'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PencilSimple size={13} weight="bold" />
            <span>Edit</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenUpload}
          title="Upload Room Photos"
          className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700"
        >
          <UploadSimple size={14} weight="bold" />
          <span className="hidden 2xl:inline">Photos</span>
        </button>

        <button
          type="button"
          onClick={onRegenerate}
          disabled={isRegenerating}
          title="Re-run analysis with current photos or reload preset"
          className="hidden items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50 md:flex"
        >
          <ArrowsClockwise size={14} className={isRegenerating ? 'animate-spin' : ''} />
        </button>

        <button
          type="button"
          onClick={onSave}
          title="Save Room Layout"
          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
            hasUnsavedChanges
              ? 'bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400'
              : 'border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <FloppyDisk size={14} weight="bold" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title="Settings & Scene JSON"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 transition hover:bg-slate-700 hover:text-white"
        >
          <GearSix size={15} />
        </button>
      </div>
    </header>
  );
}

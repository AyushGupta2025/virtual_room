import {
  ArrowClockwise,
  FloppyDisk,
  PencilSimple,
  Plus,
  Trash,
  X,
} from '@phosphor-icons/react';
import {
  EditorMode,
  MaterialKind,
  ObjectType,
  RoomDimensions,
  RoomObject,
} from '../../types/scene';

interface ObjectInspectorProps {
  mode: EditorMode;
  lightsOn: boolean;
  selectedObject: RoomObject | null;
  allObjects: RoomObject[];
  dimensions: RoomDimensions;
  onSelectObject: (id: string | null) => void;
  onToggleLights: () => void;
  onUpdateObject: (id: string, patch: Partial<RoomObject>) => void;
  onDeleteObject: (id: string) => void;
  onAddObject: (type: ObjectType) => void;
  onSwitchToEdit: () => void;
  onSave: () => void;
}

const MATERIALS: MaterialKind[] = [
  'wood',
  'matte',
  'metal',
  'fabric',
  'glass',
  'emissive',
  'voxel',
];

export function ObjectInspector({
  mode,
  lightsOn,
  selectedObject,
  allObjects,
  dimensions,
  onSelectObject,
  onToggleLights,
  onUpdateObject,
  onDeleteObject,
  onAddObject,
  onSwitchToEdit,
  onSave,
}: ObjectInspectorProps) {
  if (!selectedObject && mode === 'normal') {
    return null;
  }

  return (
    <aside className="pointer-events-auto flex max-h-[calc(100vh-8.5rem)] w-80 flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#11161d]/95 shadow-2xl backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-teal-400">
            {mode === 'edit' ? 'Edit Mode Inspector' : 'Object Details'}
          </p>
          <h2 className="truncate text-sm font-semibold text-slate-100">
            {selectedObject ? selectedObject.name : 'Select an Object'}
          </h2>
        </div>
        {selectedObject && (
          <button
            type="button"
            onClick={() => onSelectObject(null)}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Deselect"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
        {!selectedObject ? (
          <div className="space-y-3">
            <p className="text-slate-400">
              Click any furniture or appliance in the 3D room to move, rotate, resize, or recolor
              it—or pick an item below:
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onAddObject('custom_voxel')}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/10 py-2 font-medium text-teal-300 transition hover:bg-teal-500/20"
              >
                <Plus size={14} weight="bold" />
                <span>Add Voxel Object</span>
              </button>
            </div>
            <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
              {allObjects.map((obj) => (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => onSelectObject(obj.id)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-2 text-left transition hover:border-slate-700 hover:bg-slate-800"
                >
                  <span className="truncate font-medium text-slate-200">{obj.name}</span>
                  <span className="ml-2 shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                    {obj.category}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Summary badges */}
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
              <div>
                <span className="block text-[10px] text-slate-400">Category</span>
                <span className="font-medium capitalize text-slate-200">
                  {selectedObject.category}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400">Confidence</span>
                <span className="font-mono font-medium text-teal-400">
                  {Math.round(selectedObject.confidence * 100)}%
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400">Type</span>
                <span className="font-mono text-slate-300">{selectedObject.type}</span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400">Decluttered</span>
                <span className="text-slate-200">
                  {selectedObject.simplified ? 'Minimal Voxel' : 'Detailed'}
                </span>
              </div>
            </div>

            {mode === 'normal' ? (
              <div className="space-y-3">
                {selectedObject.type === 'switchboard' && (
                  <button
                    type="button"
                    onClick={onToggleLights}
                    className={`flex w-full items-center justify-center gap-2 rounded-lg py-2 font-semibold transition ${
                      lightsOn
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'bg-slate-800 text-slate-100 ring-1 ring-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    <span>Room Lights: {lightsOn ? 'ON (Click to Turn Off)' : 'OFF (Click to Turn On)'}</span>
                  </button>
                )}

                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 font-mono text-[11px] text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Position (ft):</span>
                    <span>
                      [{selectedObject.position.map((v) => v.toFixed(1)).join(', ')}]
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span className="text-slate-400">Size (W×H×D):</span>
                    <span>
                      {selectedObject.dimensions.map((v) => v.toFixed(1)).join(' × ')} ft
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span className="text-slate-400">Rotation Y:</span>
                    <span>{selectedObject.rotation[1]}°</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onSwitchToEdit}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-600 py-2 font-semibold text-white transition hover:bg-teal-500"
                >
                  <PencilSimple size={14} weight="bold" />
                  <span>Edit Position & Appearance</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                <p className="rounded-md bg-teal-500/10 px-2.5 py-1.5 text-[11px] text-teal-300">
                  Drag the 3D gizmo arrows in the viewport or adjust exact feet below.
                </p>

                {/* Name */}
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-300">
                    Object Name
                  </label>
                  <input
                    type="text"
                    value={selectedObject.name}
                    onChange={(e) => onUpdateObject(selectedObject.id, { name: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100 focus:border-teal-500 focus:outline-none"
                  />
                </div>

                {/* Position X, Y, Z */}
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-300">
                    Position (ft) — X (0..{dimensions.length}), Y (0..{dimensions.height}), Z (0..
                    {dimensions.width})
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                      <div key={axis}>
                        <span className="mb-0.5 block font-mono text-[10px] text-slate-400">
                          {axis}
                        </span>
                        <input
                          type="number"
                          step={0.1}
                          value={selectedObject.position[idx]}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isNaN(val)) return;
                            const next: [number, number, number] = [...selectedObject.position];
                            next[idx] = val;
                            onUpdateObject(selectedObject.id, { position: next });
                          }}
                          className="w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100 focus:border-teal-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Rotation Y */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-slate-300">
                      Rotation Y ({selectedObject.rotation[1]}°)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const nextY = ((selectedObject.rotation[1] + 90 + 180) % 360) - 180;
                        onUpdateObject(selectedObject.id, {
                          rotation: [
                            selectedObject.rotation[0],
                            nextY,
                            selectedObject.rotation[2],
                          ],
                        });
                      }}
                      className="flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
                    >
                      <ArrowClockwise size={11} />
                      <span>+90°</span>
                    </button>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={5}
                    value={selectedObject.rotation[1]}
                    onChange={(e) =>
                      onUpdateObject(selectedObject.id, {
                        rotation: [
                          selectedObject.rotation[0],
                          Number(e.target.value),
                          selectedObject.rotation[2],
                        ],
                      })
                    }
                    className="w-full accent-teal-500"
                  />
                </div>

                {/* Dimensions */}
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-300">
                    Dimensions (Width × Height × Depth in ft)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['W', 'H', 'D'] as const).map((dim, idx) => (
                      <div key={dim}>
                        <span className="mb-0.5 block font-mono text-[10px] text-slate-400">
                          {dim}
                        </span>
                        <input
                          type="number"
                          min={0.2}
                          step={0.1}
                          value={selectedObject.dimensions[idx]}
                          onChange={(e) => {
                            const val = Math.max(0.2, Number(e.target.value));
                            if (Number.isNaN(val)) return;
                            const next: [number, number, number] = [...selectedObject.dimensions];
                            next[idx] = val;
                            onUpdateObject(selectedObject.id, { dimensions: next });
                          }}
                          className="w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100 focus:border-teal-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Colors & Material */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-300">
                      Primary Color
                    </label>
                    <div className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2 py-1">
                      <input
                        type="color"
                        value={selectedObject.color}
                        onChange={(e) => onUpdateObject(selectedObject.id, { color: e.target.value })}
                        className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span className="font-mono text-[10px] text-slate-300">
                        {selectedObject.color}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-300">
                      Accent Color
                    </label>
                    <div className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2 py-1">
                      <input
                        type="color"
                        value={selectedObject.secondaryColor || '#cbd5e1'}
                        onChange={(e) =>
                          onUpdateObject(selectedObject.id, { secondaryColor: e.target.value })
                        }
                        className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span className="font-mono text-[10px] text-slate-300">
                        {selectedObject.secondaryColor || '#cbd5e1'}
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-300">
                    Material
                  </label>
                  <select
                    value={selectedObject.material}
                    onChange={(e) =>
                      onUpdateObject(selectedObject.id, {
                        material: e.target.value as MaterialKind,
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 capitalize text-slate-100 focus:border-teal-500 focus:outline-none"
                  >
                    {MATERIALS.map((mat) => (
                      <option key={mat} value={mat}>
                        {mat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Footer Actions */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onSave}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-teal-600 py-2 font-semibold text-white transition hover:bg-teal-500"
                  >
                    <FloppyDisk size={14} weight="bold" />
                    <span>Save Room</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteObject(selectedObject.id)}
                    title="Exclude & remove this object permanently from saved room"
                    className="flex items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-2 text-rose-300 transition hover:bg-rose-500/20"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

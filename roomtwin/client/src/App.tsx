import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CameraPreferences,
  CameraPreset,
  CutawayMode,
  EditorMode,
  ObjectType,
  RoomDimensions,
  RoomObject,
  RoomScene,
} from './types/scene';
import {
  AgentExecution,
  AgentProfile,
  AppSectionView,
  CharacterAsset,
  PendingApproval,
  ToolCatalogItem,
  VisualState,
} from './types/agents';
import {
  analyzeRoomPhotos,
  fetchDemoRoom,
  fetchHealth,
  ProviderStatus,
} from './services/api';
import {
  fetchActivitySnapshot,
  fetchAgents,
  fetchCharacterAssets,
  fetchToolCatalog,
  patchAgent,
  syncAgentAmbientState,
} from './services/agentApi';
import {
  clearExcludedObjectIds,
  clearSavedScene,
  loadCameraPreferences,
  loadSceneFromStorage,
  saveCameraPreferences,
  saveExcludedObjectId,
  saveSceneToStorage,
} from './utils/persistence';
import { clampObjectToRoom } from './utils/sceneValidation';
import { RoomBehaviorCommand } from './engine/ambientActivityEngine';
import { RoomCanvas } from './components/scene/RoomCanvas';
import { TopBar } from './components/ui/TopBar';
import { CameraControlsBar } from './components/ui/CameraControlsBar';
import { StatusBanner } from './components/ui/StatusBanner';
import { ObjectInspector } from './components/ui/ObjectInspector';
import { SelectedPhotoItem, UploadModal } from './components/ui/UploadModal';
import { SettingsModal } from './components/ui/SettingsModal';
import { AgentRosterSidebar } from './components/agents/AgentRosterSidebar';
import { AgentDetailPanel } from './components/agents/AgentDetailPanel';
import { AddAgentModal } from './components/agents/AddAgentModal';
import { GlobalCommandBar } from './components/agents/GlobalCommandBar';
import {
  FinanceWorkspaceModal,
  TasksWorkspaceModal,
} from './components/workspaces/TasksFinanceWorkspaces';
import {
  ActivityHistoryModal,
  AgentsDirectoryModal,
  KnowledgeWorkspaceModal,
  NewsWorkspaceModal,
} from './components/workspaces/KnowledgeNewsActivityWorkspaces';

const DEFAULT_DIMENSIONS: RoomDimensions = { length: 18, width: 12, height: 10 };

const DEFAULT_CAMERA_PREFS: CameraPreferences = {
  position: [3.0, 19.5, 27.5],
  target: [9.0, 4.5, 6.0],
  cutawayMode: 'auto',
  showCeiling: false,
};

const INITIAL_FALLBACK_SCENE: RoomScene = {
  version: '1.0',
  roomName: 'My Room',
  source: 'demo_preset',
  architecture: {
    dimensions: DEFAULT_DIMENSIONS,
    wallColor: '#f1f2ee',
    accentWall: {
      wall: 'east_xMax',
      color: '#2e7d82',
      secondaryColor: '#a49b80',
      pattern: 'damask_teal',
    },
    floor: {
      color: '#dcdcd2',
      secondaryColor: '#c2c4ba',
      style: 'marble',
    },
    ceiling: {
      color: '#f4f6f9',
      accentColor: '#58b0e3',
      style: 'false_ceiling_blue_white',
    },
    ambientLighting: [{ color: '#e633c6', position: [8.7, 1.4, 10.9], intensity: 3.2 }],
  },
  objects: [],
  excludedClutter: [],
  notes: ['Loading room layout...'],
};

export default function App() {
  const [scene, setScene] = useState<RoomScene>(() => loadSceneFromStorage() || INITIAL_FALLBACK_SCENE);
  const [mode, setMode] = useState<EditorMode>('normal');
  const [activeSection, setActiveSection] = useState<AppSectionView>('room');
  const [lightsOn, setLightsOn] = useState(true);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Multi-Agent World state
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [allAgentsIncArchived, setAllAgentsIncArchived] = useState<AgentProfile[]>([]);
  const [characterAssets, setCharacterAssets] = useState<CharacterAsset[]>([]);
  const [toolsCatalog, setToolsCatalog] = useState<ToolCatalogItem[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [isAddAgentOpen, setIsAddAgentOpen] = useState(false);
  const [globalAmbientPaused, setGlobalAmbientPaused] = useState(false);
  const [behaviorCommand, setBehaviorCommand] = useState<{
    cmd: RoomBehaviorCommand;
    seq: number;
  } | null>(null);
  const [executions, setExecutions] = useState<AgentExecution[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);

  const [cameraPrefs, setCameraPrefs] = useState<CameraPreferences>(
    () => loadCameraPreferences() || DEFAULT_CAMERA_PREFS
  );
  const [cameraCommand, setCameraCommand] = useState<{ preset: CameraPreset; seq: number } | null>(
    null
  );

  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [photos, setPhotos] = useState<SelectedPhotoItem[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisErrorCode, setAnalysisErrorCode] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const refreshAgentsAndActivity = useCallback(async () => {
    try {
      const [activeList, fullList, assetsList, act] = await Promise.all([
        fetchAgents(false),
        fetchAgents(true),
        fetchCharacterAssets(),
        fetchActivitySnapshot(),
      ]);
      setAgents(activeList);
      setAllAgentsIncArchived(fullList);
      setCharacterAssets(assetsList);
      setExecutions(act.executions);
      setPendingApprovals(act.pendingApprovals);
    } catch {
      // Backend starting or offline
    }
  }, []);

  // Initial load: health, demo room, agents, assets, tool catalog
  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((res) => {
        if (active) setProviderStatus(res.provider);
      })
      .catch(() => {});

    fetchToolCatalog()
      .then((tools) => {
        if (active) setToolsCatalog(tools);
      })
      .catch(() => {});

    void refreshAgentsAndActivity();

    const existing = loadSceneFromStorage();
    const shouldUpgradeDemoLength =
      existing &&
      existing.source === 'demo_preset' &&
      existing.architecture.dimensions.length === 14;

    if (!existing || shouldUpgradeDemoLength) {
      fetchDemoRoom(DEFAULT_DIMENSIONS)
        .then((demo) => {
          if (!active) return;
          setScene(demo);
          saveSceneToStorage(demo);
          if (shouldUpgradeDemoLength) {
            handleCameraPrefsChange({
              position: DEFAULT_CAMERA_PREFS.position,
              target: DEFAULT_CAMERA_PREFS.target,
            });
          }
        })
        .catch(() => {});
    }

    const pollId = window.setInterval(() => {
      void refreshAgentsAndActivity();
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(pollId);
    };
  }, [refreshAgentsAndActivity]);

  const handleToggleLights = useCallback(() => {
    setLightsOn((prev) => {
      const next = !prev;
      showToast(next ? 'Room lights turned ON' : 'Room lights turned OFF');
      return next;
    });
  }, [showToast]);

  const selectedObject = useMemo(
    () => scene.objects.find((o) => o.id === selectedObjectId) || null,
    [scene.objects, selectedObjectId]
  );

  const selectedAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) || null,
    [agents, selectedAgentId]
  );

  const handleSelectObject = useCallback((id: string | null) => {
    setSelectedObjectId(id);
    if (id) setSelectedAgentId(null);
  }, []);

  const handleSelectAgent = useCallback((id: string | null) => {
    setSelectedAgentId(id);
    if (id) setSelectedObjectId(null);
  }, []);

  const handleRoomBehaviorCommand = useCallback(
    (cmd: RoomBehaviorCommand) => {
      if (cmd.type === 'pause_ambient') {
        setGlobalAmbientPaused(true);
        showToast('Ambient agent activities paused.');
        return;
      }
      if (cmd.type === 'resume_ambient') {
        setGlobalAmbientPaused(false);
        showToast('Ambient agent activities resumed.');
        return;
      }
      setBehaviorCommand((prev) => ({ cmd, seq: (prev?.seq || 0) + 1 }));
    },
    [showToast]
  );

  const handleAgentVisualTransition = useCallback(
    (
      agentId: string,
      visualState: VisualState,
      currentActivity: string,
      location: string,
      position: [number, number, number],
      facingDeg: number
    ) => {
      setAgents((prev) =>
        prev.map((a) =>
          a.id === agentId
            ? {
                ...a,
                visualState,
                currentActivity,
                roomPosition: {
                  ...a.roomPosition,
                  x: position[0],
                  y: position[1],
                  z: position[2],
                  facingDeg,
                },
              }
            : a
        )
      );

      void syncAgentAmbientState(agentId, {
        visualState,
        currentActivity,
        location,
        roomPosition: {
          x: position[0],
          y: position[1],
          z: position[2],
          facingDeg,
          locked: false,
          preferredAnchor: location,
        },
      }).catch(() => {});
    },
    []
  );

  const handleTogglePauseAgent = useCallback(
    async (agent: AgentProfile) => {
      const nextStatus = agent.operationalStatus === 'paused' ? 'idle' : 'paused';
      await patchAgent(agent.id, {
        operationalStatus: nextStatus,
        currentActivity: nextStatus === 'paused' ? 'Paused by user' : 'Resumed in room',
      });
      await refreshAgentsAndActivity();
    },
    [refreshAgentsAndActivity]
  );

  const handleCameraPrefsChange = useCallback((patch: Partial<CameraPreferences>) => {
    setCameraPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveCameraPreferences(next);
      return next;
    });
  }, []);

  const handleSelectPreset = useCallback((preset: CameraPreset) => {
    setCameraCommand((prev) => ({ preset, seq: (prev?.seq || 0) + 1 }));
  }, []);

  const handleCycleCutaway = useCallback(() => {
    const order: CutawayMode[] = ['auto', 'open_front', 'full'];
    const idx = order.indexOf(cameraPrefs.cutawayMode);
    handleCameraPrefsChange({ cutawayMode: order[(idx + 1) % order.length] });
  }, [cameraPrefs.cutawayMode, handleCameraPrefsChange]);

  const handleUpdateObject = useCallback((id: string, patch: Partial<RoomObject>) => {
    setScene((prev) => {
      const nextObjects = prev.objects.map((obj) => {
        if (obj.id !== id) return obj;
        return clampObjectToRoom({ ...obj, ...patch }, prev.architecture.dimensions);
      });
      return { ...prev, objects: nextObjects };
    });
    setHasUnsavedChanges(true);
  }, []);

  const handleObjectPositionChange = useCallback(
    (id: string, position: [number, number, number]) => {
      handleUpdateObject(id, { position });
    },
    [handleUpdateObject]
  );

  const handleDeleteObject = useCallback(
    (id: string) => {
      setScene((prev) => {
        const target = prev.objects.find((o) => o.id === id);
        if (!target) return prev;
        saveExcludedObjectId(id);
        const nextScene: RoomScene = {
          ...prev,
          objects: prev.objects.filter((o) => o.id !== id),
          excludedClutter: [
            ...prev.excludedClutter,
            { name: target.name, reason: 'Manually excluded by user in RoomTwin Editor' },
          ],
        };
        saveSceneToStorage(nextScene);
        return nextScene;
      });
      setSelectedObjectId(null);
      setHasUnsavedChanges(false);
      showToast('Object removed and excluded from future reloads.');
    },
    [showToast]
  );

  const handleAddObject = useCallback(
    (type: ObjectType) => {
      const dims = scene.architecture.dimensions;
      const newId = `${type}_${Date.now().toString().slice(-4)}`;
      const newObj: RoomObject = {
        id: newId,
        name: 'New Voxel Object',
        category: 'furniture',
        type,
        position: [Number((dims.length / 2).toFixed(2)), 0, Number((dims.width / 2).toFixed(2))],
        dimensions: [1.5, 1.5, 1.5],
        rotation: [0, 0, 0],
        color: '#2e7d82',
        secondaryColor: '#cbd5e1',
        material: 'voxel',
        appearance: 'voxel',
        interactive: true,
        simplified: true,
        confidence: 1,
        wallAttachment: 'none',
      };
      setScene((prev) => ({
        ...prev,
        objects: [...prev.objects, newObj],
      }));
      setSelectedObjectId(newId);
      setHasUnsavedChanges(true);
    },
    [scene.architecture.dimensions]
  );

  const handleSave = useCallback(() => {
    saveSceneToStorage(scene);
    setHasUnsavedChanges(false);
    showToast('RoomTwin layout saved locally.');
  }, [scene, showToast]);

  const handleAnalyzeRoom = useCallback(
    async (dimensions: RoomDimensions, allowDemoFallback = false) => {
      setIsAnalyzing(true);
      setAnalysisError(null);
      setAnalysisErrorCode(null);

      try {
        const files = photos.map((p) => p.file);
        const res = await analyzeRoomPhotos(files, dimensions, { allowDemoFallback });
        clearExcludedObjectIds();
        setScene(res.scene);
        saveSceneToStorage(res.scene);
        setHasUnsavedChanges(false);
        setSelectedObjectId(null);
        setIsUploadOpen(false);
        handleSelectPreset('isometric');
        showToast(
          res.mode === 'ai_reconstructed'
            ? 'Room reconstructed from uploaded photos!'
            : 'Loaded calibrated Demo Preset (sample room).'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Room analysis failed.';
        const code = (err as Error & { code?: string }).code || null;
        setAnalysisError(msg);
        setAnalysisErrorCode(code);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [photos, handleSelectPreset, showToast]
  );

  const handleRegenerate = useCallback(() => {
    if (photos.length > 0) {
      handleAnalyzeRoom(scene.architecture.dimensions, !providerStatus?.configured);
    } else {
      setIsUploadOpen(true);
    }
  }, [photos.length, handleAnalyzeRoom, scene.architecture.dimensions, providerStatus?.configured]);

  const handleResetSaved = useCallback(async () => {
    clearSavedScene();
    try {
      const demo = await fetchDemoRoom(DEFAULT_DIMENSIONS);
      setScene(demo);
      saveSceneToStorage(demo);
      setSelectedObjectId(null);
      setHasUnsavedChanges(false);
      setIsSettingsOpen(false);
      handleSelectPreset('isometric');
      showToast('Saved room reset to default 18 × 12 × 10 ft Demo Preset.');
    } catch {
      showToast('Cleared local storage.');
    }
  }, [handleSelectPreset, showToast]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0d1117] text-slate-100">
      <TopBar
        roomName={scene.roomName}
        mode={mode}
        activeSection={activeSection}
        hasUnsavedChanges={hasUnsavedChanges}
        isRegenerating={isAnalyzing}
        pendingApprovalCount={pendingApprovals.length}
        onModeChange={setMode}
        onSectionChange={setActiveSection}
        onOpenUpload={() => {
          setAnalysisError(null);
          setAnalysisErrorCode(null);
          setIsUploadOpen(true);
        }}
        onRegenerate={handleRegenerate}
        onSave={handleSave}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Main 3D Living Room World + Floating Agent UI */}
      <main className="relative flex-1 overflow-hidden">
        <RoomCanvas
          scene={scene}
          mode={mode}
          lightsOn={lightsOn}
          selectedObjectId={selectedObjectId}
          agents={agents}
          characterAssets={characterAssets}
          selectedAgentId={selectedAgentId}
          globalAmbientPaused={globalAmbientPaused}
          behaviorCommand={behaviorCommand}
          cameraPrefs={cameraPrefs}
          cameraCommand={cameraCommand}
          onSelectObject={handleSelectObject}
          onSelectAgent={handleSelectAgent}
          onAgentVisualTransition={handleAgentVisualTransition}
          onToggleLights={handleToggleLights}
          onObjectPositionChange={handleObjectPositionChange}
          onCameraPrefsChange={handleCameraPrefsChange}
        />

        {/* Top-left Status & Dimension Badge + Left Agent Roster */}
        <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col gap-2.5">
          <StatusBanner scene={scene} onOpenSettings={() => setIsSettingsOpen(true)} />
          <AgentRosterSidebar
            agents={agents}
            selectedAgentId={selectedAgentId}
            globalAmbientPaused={globalAmbientPaused}
            onSelectAgent={(id) => handleSelectAgent(id)}
            onOpenAddAgent={() => setIsAddAgentOpen(true)}
            onTogglePauseAgent={handleTogglePauseAgent}
            onToggleGlobalAmbient={() =>
              handleRoomBehaviorCommand({
                type: globalAmbientPaused ? 'resume_ambient' : 'pause_ambient',
              })
            }
            onAllToWorkstations={() =>
              handleRoomBehaviorCommand({ type: 'return_workstations' })
            }
          />
        </div>

        {/* Right-side Selected Agent Panel OR Object Inspector */}
        <div className="pointer-events-none absolute right-3 top-3 z-10">
          {selectedAgent ? (
            <AgentDetailPanel
              agent={selectedAgent}
              assets={characterAssets}
              toolsCatalog={toolsCatalog}
              onClose={() => setSelectedAgentId(null)}
              onAgentUpdated={refreshAgentsAndActivity}
              onRoomBehaviorCommand={handleRoomBehaviorCommand}
              onOpenSection={setActiveSection}
            />
          ) : (
            <ObjectInspector
              mode={mode}
              lightsOn={lightsOn}
              selectedObject={selectedObject}
              allObjects={scene.objects}
              dimensions={scene.architecture.dimensions}
              onSelectObject={handleSelectObject}
              onToggleLights={handleToggleLights}
              onUpdateObject={handleUpdateObject}
              onDeleteObject={handleDeleteObject}
              onAddObject={handleAddObject}
              onSwitchToEdit={() => setMode('edit')}
              onSave={handleSave}
            />
          )}
        </div>

        {/* Bottom-center Global Command Centre + Camera Controls */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex flex-col items-center gap-2 px-4">
          <GlobalCommandBar
            agents={agents}
            executions={executions}
            pendingApprovals={pendingApprovals}
            onRefreshAll={refreshAgentsAndActivity}
            onRoomBehaviorCommand={handleRoomBehaviorCommand}
          />
          <CameraControlsBar
            cutawayMode={cameraPrefs.cutawayMode}
            showCeiling={cameraPrefs.showCeiling}
            onSelectPreset={handleSelectPreset}
            onCycleCutaway={handleCycleCutaway}
            onToggleCeiling={() =>
              handleCameraPrefsChange({ showCeiling: !cameraPrefs.showCeiling })
            }
          />
        </div>

        {/* Toast Notification */}
        {toast && (
          <div className="pointer-events-none absolute bottom-28 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-teal-500/40 bg-[#11161d]/95 px-4 py-2 text-xs font-medium text-teal-200 shadow-xl backdrop-blur-md">
            {toast}
          </div>
        )}
      </main>

      {/* Dedicated Specialist Workspaces */}
      {activeSection === 'tasks' && (
        <TasksWorkspaceModal onClose={() => setActiveSection('room')} />
      )}
      {activeSection === 'finance' && (
        <FinanceWorkspaceModal onClose={() => setActiveSection('room')} />
      )}
      {activeSection === 'knowledge' && (
        <KnowledgeWorkspaceModal onClose={() => setActiveSection('room')} />
      )}
      {activeSection === 'news' && (
        <NewsWorkspaceModal onClose={() => setActiveSection('room')} />
      )}
      {activeSection === 'agents' && (
        <AgentsDirectoryModal
          agents={allAgentsIncArchived}
          assets={characterAssets}
          onClose={() => setActiveSection('room')}
          onRefresh={refreshAgentsAndActivity}
          onOpenAddAgent={() => setIsAddAgentOpen(true)}
        />
      )}
      {activeSection === 'activity' && (
        <ActivityHistoryModal onClose={() => setActiveSection('room')} />
      )}

      <AddAgentModal
        isOpen={isAddAgentOpen}
        assets={characterAssets}
        toolsCatalog={toolsCatalog}
        onClose={() => setIsAddAgentOpen(false)}
        onAgentCreated={refreshAgentsAndActivity}
        onAssetUploaded={refreshAgentsAndActivity}
      />

      <UploadModal
        isOpen={isUploadOpen}
        initialDimensions={scene.architecture.dimensions}
        photos={photos}
        isAnalyzing={isAnalyzing}
        error={analysisError}
        errorCode={analysisErrorCode}
        providerConfigured={Boolean(providerStatus?.configured)}
        onClose={() => setIsUploadOpen(false)}
        onPhotosChange={setPhotos}
        onAnalyze={handleAnalyzeRoom}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        scene={scene}
        providerStatus={providerStatus}
        onClose={() => setIsSettingsOpen(false)}
        onResetSaved={handleResetSaved}
      />
    </div>
  );
}

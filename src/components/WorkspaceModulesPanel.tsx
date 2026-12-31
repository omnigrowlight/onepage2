import React from 'react';
import { Lock } from 'lucide-react';
import {
  MODULE_PRESETS,
  buildPresetModulesMap,
  detectActivePreset,
  getEnabledModuleCounts,
  getSectorModules,
  isModuleEnabled,
  type ModuleGroup,
  type ModulePresetId,
} from '../data/modulesConfig';
import type { OmniGrowData, WorkspaceTab } from '../types/omnigrow';

interface WorkspaceModulesPanelProps {
  data: OmniGrowData;
  onUpdateData: (updater: (prev: OmniGrowData) => OmniGrowData) => void;
  onNotify: (msg: string) => void;
}

const GROUP_ORDER: ModuleGroup[] = [
  'Core',
  'Front office',
  'Finance',
  'Documents & access',
  'Growth',
];

export const WorkspaceModulesPanel: React.FC<WorkspaceModulesPanelProps> = ({
  data,
  onUpdateData,
  onNotify,
}) => {
  const { settings } = data;
  const sectorModules = getSectorModules(settings.sector);
  const { enabled, total } = getEnabledModuleCounts(settings);
  const activePreset = detectActivePreset(settings);

  const applyPreset = (presetId: ModulePresetId) => {
    const presetMeta = MODULE_PRESETS.find((p) => p.id === presetId);
    const nextMap = buildPresetModulesMap(settings.sector, presetId);
    onUpdateData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        enabledAppModules: nextMap,
      },
    }));
    onNotify(`Applied ${presetMeta?.label ?? presetId} module preset.`);
  };

  const toggleModule = (tab: WorkspaceTab, label: string, locked?: boolean) => {
    if (locked) return;
    const currentlyEnabled = isModuleEnabled(settings, tab);
    const nextEnabled = !currentlyEnabled;
    onUpdateData((prev) => {
      const currentMap = prev.settings.enabledAppModules ?? {};
      return {
        ...prev,
        settings: {
          ...prev.settings,
          enabledAppModules: {
            ...currentMap,
            [tab]: nextEnabled,
          },
        },
      };
    });
    onNotify(
      nextEnabled
        ? `${label} enabled and shown in the menu.`
        : `${label} hidden. Your saved records are kept and you can re-enable it anytime.`
    );
  };

  return (
    <section className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Workspace modules
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Turn optional sections on or off to match how your team works. Disabling a module only hides it — no data is deleted.
          </p>
        </div>
        <div className="text-xs font-mono-num text-[#475569] shrink-0 sm:text-right">
          <span className="font-semibold text-[#0F172A]">
            {enabled} of {total}
          </span>{' '}
          enabled
          {activePreset === 'custom' && (
            <span className="block text-[11px] text-[#64748B] font-sans">Custom selection</span>
          )}
        </div>
      </div>

      {/* Presets */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {MODULE_PRESETS.map((preset) => {
          const isActive = activePreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#0F5C4D] bg-[#EAF3F1]/45'
                  : 'border-[#E4E7EC] hover:border-[#D0D5DD] bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F172A]">{preset.label}</span>
                {isActive && (
                  <span className="text-[11px] font-medium text-[#0F5C4D]">Active</span>
                )}
              </div>
              <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                {preset.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Grouped module switches */}
      <div className="space-y-4 pt-1">
        {GROUP_ORDER.map((group) => {
          const groupModules = sectorModules.filter((m) => m.group === group);
          if (groupModules.length === 0) return null;

          return (
            <div key={group} className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                {group}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {groupModules.map((mod) => {
                  const on = isModuleEnabled(settings, mod.id);
                  return (
                    <div
                      key={mod.id}
                      className={`p-3.5 rounded-lg border flex items-start justify-between gap-3 transition-colors ${
                        on ? 'border-[#E4E7EC] bg-white' : 'border-[#E4E7EC] bg-[#F7F8FA]/80'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p
                            className={`text-sm font-medium ${
                              on ? 'text-[#0F172A]' : 'text-[#64748B]'
                            }`}
                          >
                            {mod.label}
                          </p>
                          {mod.locked && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                              <Lock className="w-3 h-3" />
                              Always on
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">
                          {mod.description}
                        </p>
                      </div>

                      {!mod.locked ? (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={on}
                          aria-label={`${on ? 'Disable' : 'Enable'} ${mod.label}`}
                          onClick={() => toggleModule(mod.id, mod.label, mod.locked)}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer mt-0.5 ${
                            on ? 'bg-[#0F5C4D]' : 'bg-[#CBD5E1]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-xs ${
                              on ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      ) : (
                        <span
                          aria-hidden="true"
                          className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-[#EAF3F1] mt-0.5 justify-end pr-1"
                        >
                          <span className="inline-block h-4 w-4 rounded-full bg-[#0F5C4D]/60" />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

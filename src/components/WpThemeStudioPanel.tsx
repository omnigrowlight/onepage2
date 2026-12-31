import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  Package,
  Palette,
  UploadCloud,
} from 'lucide-react';
import { getSectorCopyPack, resolveSectorCategory } from '../data/siteThemes';
import { downloadTextFile } from '../store/storage';
import type { OmniGrowData } from '../types/omnigrow';
import type { WpThemeVibeConfig } from '../types/wpVibe';
import {
  buildDefaultWpVibe,
  downloadWordPressThemeZip,
  generateOmniGrowConnectorPluginFiles,
  generateWordPressThemeFiles,
  getWpVibeStorageKey,
  loadSavedWpVibe,
} from '../utils/wpThemeGenerator';
import { WpDeployPushPanel } from './WpDeployPushPanel';
import { WpVibeDesigner } from './WpVibeDesigner';

interface WpThemeStudioPanelProps {
  data: OmniGrowData;
  onNotify: (msg: string) => void;
  onVibeChange?: (vibe: WpThemeVibeConfig) => void;
}

type StudioMode = 'design' | 'code' | 'push';

export const WpThemeStudioPanel: React.FC<WpThemeStudioPanelProps> = ({
  data,
  onNotify,
  onVibeChange,
}) => {
  const storageKey = getWpVibeStorageKey(data.settings.slug);
  const tenantSignature = `${data.settings.slug}:${data.settings.sector}:${data.settings.sectorTemplateCategory ?? ''}`;

  const [vibe, setVibe] = useState<WpThemeVibeConfig>(() => loadSavedWpVibe(data));
  const [lastSignature, setLastSignature] = useState(tenantSignature);

  // Re-load saved theme or regenerate sector defaults when switching tenant or sector template
  useEffect(() => {
    if (tenantSignature !== lastSignature) {
      setLastSignature(tenantSignature);
      const next = loadSavedWpVibe(data);
      const expectedCat = resolveSectorCategory(
        data.settings.sector,
        data.settings.sectorTemplateCategory
      );
      // If stored vibe belongs to an old sector category after switching tenant template, reset cleanly
      if (
        next.sectorCategory &&
        data.settings.sectorTemplateCategory &&
        next.sectorCategory !== expectedCat &&
        lastSignature.startsWith(`${data.settings.slug}:`)
      ) {
        setVibe(buildDefaultWpVibe(data, expectedCat));
      } else {
        setVibe(next);
      }
    }
  }, [tenantSignature, lastSignature, data]);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(vibe));
    } catch {
      // Ignore storage quota errors
    }
    onVibeChange?.(vibe);
  }, [storageKey, vibe, onVibeChange]);

  const resolvedCategory =
    vibe.sectorCategory ??
    resolveSectorCategory(data.settings.sector, data.settings.sectorTemplateCategory);
  const copy = useMemo(
    () =>
      getSectorCopyPack(
        data.settings.sector,
        resolvedCategory,
        data.settings.sectorTemplateTerminology
      ),
    [data.settings.sector, resolvedCategory, data.settings.sectorTemplateTerminology]
  );

  const { themeSlug, theme, files: themeFiles } = useMemo(
    () => generateWordPressThemeFiles(data, vibe),
    [data, vibe]
  );
  const { pluginSlug, files: pluginFiles } = useMemo(
    () => generateOmniGrowConnectorPluginFiles(data, resolvedCategory),
    [data, resolvedCategory]
  );

  const [studioMode, setStudioMode] = useState<StudioMode>('design');
  const [inspectPkg, setInspectPkg] = useState<'theme' | 'plugin'>('theme');
  const activeFiles = inspectPkg === 'theme' ? themeFiles : pluginFiles;
  const activeFolderSlug = inspectPkg === 'theme' ? themeSlug : pluginSlug;

  const [selectedPath, setSelectedPath] = useState<string>(themeFiles[0].path);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeFile = activeFiles.find((f) => f.path === selectedPath) ?? activeFiles[0];

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      const filename = await downloadWordPressThemeZip(data, vibe);
      onNotify(`Downloaded your ${copy.sectorLabel} WordPress + WooCommerce theme: ${filename}`);
    } catch {
      onNotify('Could not package the theme ZIP. Try again.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleCopyFile = () => {
    navigator.clipboard?.writeText(activeFile.content).catch(() => {});
    setCopiedPath(activeFile.path);
    onNotify(`Copied ${activeFile.path} to clipboard.`);
    window.setTimeout(() => {
      setCopiedPath((curr) => (curr === activeFile.path ? null : curr));
    }, 2000);
  };

  const handleDownloadSingle = () => {
    const safeName = activeFile.path.split('/').pop() ?? activeFile.path;
    downloadTextFile(safeName, activeFile.content, 'text/plain;charset=utf-8;');
    onNotify(`Downloaded ${safeName}`);
  };

  const handleResetVibe = () => {
    const fresh = buildDefaultWpVibe(data);
    setVibe(fresh);
    onNotify(`Reset visual designer to ${copy.sectorLabel} starter defaults.`);
  };

  return (
    <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
      {/* Top Header */}
      <div className="px-6 py-4 border-b border-[#E4E7EC] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            WordPress + WooCommerce theme &amp; plugin studio
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Sector: <span className="font-semibold text-[#0F5C4D]">{copy.sectorLabel}</span> · Theme{' '}
            <span className="font-mono-num text-[#0F172A]">{themeSlug}</span> ({theme.name}) &amp;
            plugin <span className="font-mono-num text-[#0F172A]">{pluginSlug}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-[#E4E7EC] overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setStudioMode('design')}
              className={`px-3 py-1.5 inline-flex items-center gap-1.5 cursor-pointer ${
                studioMode === 'design'
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                  : 'bg-white text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              Visual Designer
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('code')}
              className={`px-3 py-1.5 border-l border-[#E4E7EC] inline-flex items-center gap-1.5 cursor-pointer ${
                studioMode === 'code'
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                  : 'bg-white text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              Code ({themeFiles.length + pluginFiles.length})
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('push')}
              className={`px-3 py-1.5 border-l border-[#E4E7EC] inline-flex items-center gap-1.5 cursor-pointer ${
                studioMode === 'push'
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                  : 'bg-white text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <UploadCloud className="w-3.5 h-3.5" />
              History
            </button>
          </div>

          <button
            type="button"
            disabled={downloadingZip}
            onClick={handleDownloadZip}
            className="px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#E4E7EC] hover:border-[#0F5C4D] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Package className="w-3.5 h-3.5" />
            {downloadingZip ? 'Packaging…' : 'Export ZIP'}
          </button>

          <button
            type="button"
            onClick={() => setStudioMode('push')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] hover:bg-[#0B4A3E] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            Push to Enhance
          </button>
        </div>
      </div>

      {/* Key alignment specs */}
      <div className="px-6 py-2.5 bg-[#F7F8FA] border-b border-[#E4E7EC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>WordPress 6.2–6.7</span>
          <span aria-hidden="true">·</span>
          <span>WooCommerce Shop / Cart / Checkout</span>
          <span aria-hidden="true">·</span>
          <span>
            Active accent <span className="font-mono-num font-semibold text-[#0F172A]">{vibe.accentHex}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <code className="font-mono-num text-[#0F172A]">[omnigrow_enquiry]</code> shortcode
          </span>
        </div>
        {studioMode === 'code' && (
          <div className="inline-flex rounded-md border border-[#E4E7EC] bg-white overflow-hidden text-[11px]">
            <button
              type="button"
              onClick={() => {
                setInspectPkg('theme');
                setSelectedPath(themeFiles[0].path);
              }}
              className={`px-2.5 py-1 cursor-pointer ${
                inspectPkg === 'theme'
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                  : 'text-[#475569]'
              }`}
            >
              Theme ({themeFiles.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setInspectPkg('plugin');
                setSelectedPath(pluginFiles[0].path);
              }}
              className={`px-2.5 py-1 border-l border-[#E4E7EC] cursor-pointer ${
                inspectPkg === 'plugin'
                  ? 'bg-[#EAF3F1] text-[#0F5C4D] font-semibold'
                  : 'text-[#475569]'
              }`}
            >
              Plugin ({pluginFiles.length})
            </button>
          </div>
        )}
      </div>

      {/* Mode 1: Visual Designer */}
      {studioMode === 'design' && (
        <WpVibeDesigner
          data={data}
          vibe={vibe}
          onChange={setVibe}
          onReset={handleResetVibe}
          onGoToPush={() => setStudioMode('push')}
          onNotify={onNotify}
        />
      )}

      {/* Mode 2: Generated Code & Files */}
      {studioMode === 'code' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[380px]">
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E4E7EC] divide-y divide-[#F1F5F9] max-h-[460px] overflow-y-auto">
            {activeFiles.map((file) => {
              const active = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-4 py-2.5 transition-colors cursor-pointer ${
                    active ? 'bg-[#EAF3F1]' : 'hover:bg-[#F7F8FA]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileCode2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-[#0F5C4D]' : 'text-[#94A3B8]'
                      }`}
                    />
                    <span
                      className={`font-mono-num text-xs truncate ${
                        active ? 'font-semibold text-[#0F5C4D]' : 'text-[#0F172A]'
                      }`}
                    >
                      {file.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] mt-0.5 pl-5 line-clamp-1">
                    {file.role}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 flex flex-col bg-[#0F172A] min-w-0">
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 text-xs">
              <span className="font-mono-num text-white/90 truncate">
                {activeFolderSlug}/{activeFile.path}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyFile}
                  className="px-2.5 py-1 text-[11px] font-medium text-white/90 bg-white/10 hover:bg-white/20 rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedPath === activeFile.path ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedPath === activeFile.path ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSingle}
                  className="px-2.5 py-1 text-[11px] font-medium text-white/90 bg-white/10 hover:bg-white/20 rounded-md inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  File
                </button>
              </div>
            </div>
            <pre className="p-4 text-[11px] leading-relaxed font-mono-num text-[#E2E8F0] overflow-auto max-h-[420px] flex-1">
              {activeFile.content}
            </pre>
          </div>
        </div>
      )}

      {/* Mode 3: Direct Enhance Push + Version History & Rollback */}
      {studioMode === 'push' && (
        <WpDeployPushPanel data={data} vibe={vibe} onNotify={onNotify} />
      )}
    </section>
  );
};

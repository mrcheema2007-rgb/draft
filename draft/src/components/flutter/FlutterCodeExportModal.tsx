import React, { useState } from 'react';
import {
  X,
  Download,
  Copy,
  Check,
  Smartphone,
  Terminal,
  FileCode,
} from 'lucide-react';
import {
  flutterMainDartCode,
  flutterPubspecYaml,
  flutterApiServiceDart,
  flutterOrderPdfDart,
} from '../../utils/flutterAppCode';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

type ExportTab = 'main' | 'api' | 'pdf' | 'yaml';

export const FlutterCodeExportModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const [activeFile, setActiveFile] = useState<ExportTab>('main');
  const [copiedTab, setCopiedTab] = useState<ExportTab | null>(null);

  if (!isOpen) return null;

  const fileMap: Record<ExportTab, { label: string; filename: string; content: string }> = {
    main: { label: 'lib/main.dart', filename: 'main.dart', content: flutterMainDartCode },
    api: { label: 'lib/services/api_service.dart', filename: 'api_service.dart', content: flutterApiServiceDart },
    pdf: { label: 'lib/utils/order_pdf.dart', filename: 'order_pdf.dart', content: flutterOrderPdfDart },
    yaml: { label: 'pubspec.yaml', filename: 'pubspec.yaml', content: flutterPubspecYaml },
  };

  const current = fileMap[activeFile];

  const handleCopy = () => {
    navigator.clipboard.writeText(current.content);
    setCopiedTab(activeFile);
    setTimeout(() => setCopiedTab(null), 2000);
  };

  const handleDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl text-white overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold shadow-md">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">Flutter Cross-Platform Source Code</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Web · Android · iOS
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Unified Flutter 3.x project connecting directly to this backend API (`flutter_app/`)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close Flutter code modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab & Download Bar */}
        <div className="px-4 sm:px-5 py-3 bg-slate-950/80 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
            {(Object.keys(fileMap) as ExportTab[]).map((key) => (
              <button
                key={key}
                onClick={() => setActiveFile(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 transition-all ${
                  activeFile === key
                    ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {key === 'yaml' ? <Terminal className="w-3.5 h-3.5" /> : <FileCode className="w-3.5 h-3.5" />}
                <span>{fileMap[key].label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition-colors"
            >
              {copiedTab === activeFile ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-300" />
                  <span>Copy Code</span>
                </>
              )}
            </button>

            <button
              onClick={() => handleDownload(current.filename, current.content)}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 transition-all"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download {current.filename}</span>
            </button>
          </div>
        </div>

        {/* Code Content Preview */}
        <div className="flex-1 overflow-y-auto p-4 bg-slate-950 font-mono text-[11px] leading-relaxed select-text">
          <pre className="text-slate-300 whitespace-pre">{current.content}</pre>
        </div>

        {/* Build Commands Footnote */}
        <div className="p-4 bg-slate-900 border-t border-slate-800 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-mono text-[11px] text-slate-300">
              cd flutter_app && flutter build web --dart-define=API_BASE_URL=https://your-api.com
            </span>
          </div>

          <div className="text-[11px] text-slate-400">
            Mobile: <code className="bg-slate-800 text-amber-300 px-1.5 py-0.5 rounded-sm font-mono">flutter build apk --release</code>
          </div>
        </div>
      </div>
    </div>
  );
};

'use client';

import React, { useState, useMemo, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { X, Copy, Check } from 'lucide-react';
import { useLanguage } from '@/contexts';
import { convertFormat } from '@/utils/converters';
import { copyToClipboard } from '@/utils/clipboard';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  jsonData: string;
}

type ExportLanguage = 'typescript' | 'env' | 'python' | 'java' | 'csharp' | 'go' | 'rust';

const languages: { id: ExportLanguage; name: string }[] = [
  { id: 'typescript', name: 'TypeScript' },
  { id: 'env', name: '.ENV File' },
  { id: 'python', name: 'Python' },
  { id: 'java', name: 'Java' },
  { id: 'csharp', name: 'C#' },
  { id: 'go', name: 'Go' },
  { id: 'rust', name: 'Rust' },
];

export function ExportModal({ isOpen, onClose, jsonData }: ExportModalProps) {
  const { t } = useLanguage();
  const [selectedLang, setSelectedLang] = useState<ExportLanguage>('typescript');
  const [copied, setCopied] = useState(false);
  const isMounted = useSyncExternalStore(() => () => { }, () => true, () => false);

  const isValidJson = useMemo(() => {
    if (!jsonData.trim()) return false;
    try {
      JSON.parse(jsonData);
      return true;
    } catch {
      return false;
    }
  }, [jsonData]);

  // Tek uretec kaynagi: Converter sekmesiyle ayni convertFormat cagrisi.
  const generatedCode = useMemo(() => {
    if (!isValidJson) return `// ${t.exportModal.invalidJson}`;
    return convertFormat(jsonData, selectedLang).output;
  }, [isValidJson, jsonData, selectedLang, t.exportModal.invalidJson]);

  const handleCopy = async () => {
    const success = await copyToClipboard(generatedCode);
    if (!success) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!isOpen || !isMounted) return null;

  return createPortal(
    <>
      <div className="modal-backdrop" onClick={onClose} />

      <div className="export-modal">
        <div className="export-modal-header">
          <h2>{t.exportModal.title}</h2>
          <button className="modal-close" onClick={onClose} aria-label={t.exportModal.title}>
            <X size={18} />
          </button>
        </div>

        <div className="export-modal-body">
          <div className="export-lang-tabs">
            {languages.map((lang) => (
              <button
                key={lang.id}
                className={`export-lang-tab ${selectedLang === lang.id ? 'active' : ''}`}
                onClick={() => setSelectedLang(lang.id)}
              >
                {lang.name}
              </button>
            ))}
          </div>

          <div className="export-code-container">
            <button className="export-copy-btn" onClick={handleCopy} disabled={!isValidJson}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? t.exportModal.copied : t.exportModal.copy}</span>
            </button>
            <pre className="export-code">
              <code>{generatedCode}</code>
            </pre>
          </div>
        </div>
      </div>
    </>,
    document.body
  );
}

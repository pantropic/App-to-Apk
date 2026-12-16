import { useEffect, useState } from 'react';
import { FolderCheck, FolderOpen, X } from 'lucide-react';
import {
  isDirectoryPickerSupported,
  pickNativeSaveDirectory,
} from '../utils/directoryStorage';

interface SaveFolderModalProps {
  isOpen: boolean;
  currentFolder: string | null;
  pendingFilename?: string | null;
  onClose: () => void;
  onSelectFolder: (folderName: string, isNativeHandle: boolean) => void;
}

const PRESET_FOLDERS = [
  'Downloads/Parcel',
  'Documents/Parcel APKs',
  'Parcel/Backups',
];

export function SaveFolderModal({
  isOpen,
  currentFolder,
  pendingFilename,
  onClose,
  onSelectFolder,
}: SaveFolderModalProps) {
  const [customFolder, setCustomFolder] = useState(
    currentFolder ?? 'Downloads/Parcel',
  );
  const [pickerNote, setPickerNote] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCustomFolder(currentFolder ?? 'Downloads/Parcel');
      setPickerNote(null);
    }
  }, [isOpen, currentFolder]);

  if (!isOpen) return null;

  const canUseNativePicker = isDirectoryPickerSupported();

  const handleNativePicker = async () => {
    setPickerNote(null);
    const result = await pickNativeSaveDirectory();
    if (result.status === 'selected') {
      onSelectFolder(result.name, true);
      return;
    }
    if (result.status === 'unsupported') {
      setPickerNote(
        'Direct OS folder picking is restricted in this browser frame; confirm a saved folder label below to store files locally.',
      );
    }
  };

  const handleConfirm = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = customFolder.trim() || 'Downloads/Parcel';
    onSelectFolder(trimmed, false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose permanent APK save folder"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleConfirm}
        className="w-full max-w-md rounded-3xl bg-[var(--m3-surface)] border border-[var(--m3-outline-variant)]/50 p-6 shadow-2xl flex flex-col gap-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] flex items-center justify-center shrink-0">
              <FolderOpen size={20} aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--m3-on-surface)]">
                Choose Save Directory
              </h2>
              <p className="text-xs text-[var(--m3-on-surface-variant)] mt-0.5">
                Parcel asks once and saves all future APKs to this folder. You can change it anytime in Settings.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-circle="true"
            onClick={onClose}
            aria-label="Cancel folder selection"
            className="m3-focus min-h-[40px] min-w-[40px] -mr-2 -mt-2 rounded-full flex items-center justify-center text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {pendingFilename && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[var(--m3-surface-container)] text-xs">
            <span className="text-[var(--m3-on-surface-variant)]">Ready to save: </span>
            <span className="font-mono font-medium text-[var(--m3-on-surface)] break-all">
              {pendingFilename}
            </span>
          </div>
        )}

        {canUseNativePicker && (
          <button
            type="button"
            onClick={handleNativePicker}
            className="m3-focus min-h-[44px] px-4 rounded-full bg-[var(--m3-secondary-container)] text-[var(--m3-on-secondary-container)] text-xs font-semibold inline-flex items-center justify-center gap-2 hover:brightness-95 cursor-pointer"
          >
            <FolderOpen size={15} aria-hidden="true" />
            <span>Browse Device Folders</span>
          </button>
        )}

        {pickerNote && (
          <p className="text-xs text-[var(--m3-on-surface-variant)] leading-relaxed">
            {pickerNote}
          </p>
        )}

        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-[var(--m3-on-surface-variant)]">
            Default directory
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_FOLDERS.map((preset) => {
              const active = customFolder === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCustomFolder(preset)}
                  className={`m3-focus min-h-[36px] px-3 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                      : 'bg-[var(--m3-surface-container)] text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)]'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="save-folder-name-input"
            className="block text-xs font-medium text-[var(--m3-on-surface-variant)] mb-1.5"
          >
            Directory label
          </label>
          <input
            id="save-folder-name-input"
            type="text"
            value={customFolder}
            onChange={(e) => setCustomFolder(e.target.value)}
            placeholder="Downloads/Parcel"
            className="m3-focus w-full h-11 px-3.5 rounded-xl bg-[var(--m3-surface-container)] text-sm font-mono text-[var(--m3-on-surface)] border border-[var(--m3-outline-variant)]/50 focus:border-[var(--m3-primary)]"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="m3-focus min-h-[42px] px-4 rounded-full text-xs font-semibold text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-high)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="m3-focus min-h-[42px] px-5 rounded-full bg-[var(--m3-primary)] text-[var(--m3-on-primary)] text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-105 cursor-pointer"
          >
            <FolderCheck size={15} aria-hidden="true" />
            <span>Use this folder</span>
          </button>
        </div>
      </form>
    </div>
  );
}

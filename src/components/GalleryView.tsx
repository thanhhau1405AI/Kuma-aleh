import React, { useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  HardDrive,
  ImagePlus,
  Link as LinkIcon,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import type { CosplayTask, ReferenceImage, ReferenceKind } from '../types';
import { REFERENCE_KIND_LABELS } from '../types';
import {
  extractDriveFileId,
  getCachedDriveFolder,
  getDriveWebViewUrl,
  KUMO_DRIVE_FOLDER_NAME,
} from '../lib/googleDriveService';
import { GoogleDriveConnectButton } from './GoogleDriveConnectButton';
import { SafeImage } from './SafeImage';

interface GalleryViewProps {
  references: ReferenceImage[];
  tasks: CosplayTask[];
  currentUserUid: string;
  isOwner: boolean;
  driveConnected: boolean;
  onUploadDriveReference: (
    file: File,
    meta: {
      taskId: string;
      taskTitle: string;
      characterName: string;
      caption: string;
      kind: ReferenceKind;
    }
  ) => Promise<void>;
  onAddReference: (input: {
    taskId: string;
    taskTitle: string;
    characterName: string;
    caption: string;
    kind: ReferenceKind;
    imageData: string;
    storageProvider?: 'google_drive' | 'firestore' | 'url';
  }) => Promise<void>;
  onDeleteReference: (ref: ReferenceImage) => void | Promise<void>;
  onInspectImage: (img: ReferenceImage) => void;
  onToast: (msg: string) => void;
}

export const GalleryView: React.FC<GalleryViewProps> = ({
  references,
  tasks,
  currentUserUid,
  isOwner,
  driveConnected,
  onUploadDriveReference,
  onAddReference,
  onDeleteReference,
  onInspectImage,
  onToast,
}) => {
  const [kindFilter, setKindFilter] = useState<'all' | ReferenceKind>('all');
  const [search, setSearch] = useState('');
  const [showUpload, setShowUpload] = useState(false);

  const [uploadMode, setUploadMode] = useState<'file' | 'url'>('file');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [characterName, setCharacterName] = useState('');
  const [caption, setCaption] = useState('');
  const [kind, setKind] = useState<ReferenceKind>('reference');
  const [urlInput, setUrlInput] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const cachedFolder = getCachedDriveFolder(currentUserUid);
  const driveRefCount = useMemo(
    () => references.filter((r) => Boolean(extractDriveFileId(r.imageData, r.driveFileId))).length,
    [references]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return references.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        item.characterName.toLowerCase().includes(q) ||
        item.caption.toLowerCase().includes(q) ||
        item.taskTitle.toLowerCase().includes(q)
      );
    });
  }, [references, kindFilter, search]);

  const resolveTaskMeta = () => {
    const matched = tasks.find((t) => t.id === selectedTaskId);
    return {
      taskId: matched?.id || '',
      taskTitle: matched?.title || '',
      characterName: characterName.trim() || matched?.characterName || '',
    };
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const meta = resolveTaskMeta();
      await onUploadDriveReference(file, {
        ...meta,
        caption: caption.trim() || file.name.replace(/\.[^.]+$/, ''),
        kind,
      });
      setCaption('');
      setCharacterName('');
      setSelectedTaskId('');
      setShowUpload(false);
      onToast('Đã tải ảnh gốc lên Google Drive cá nhân và lưu vào kho!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể tải ảnh lên Google Drive.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleUrlUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim().startsWith('http')) {
      onToast('Đường dẫn ảnh phải bắt đầu bằng https://');
      return;
    }
    setBusy(true);
    try {
      const meta = resolveTaskMeta();
      await onAddReference({
        ...meta,
        caption: caption.trim() || 'Ảnh mẫu tham khảo',
        kind,
        imageData: urlInput.trim(),
        storageProvider: 'url',
      });
      setUrlInput('');
      setCaption('');
      setCharacterName('');
      setSelectedTaskId('');
      setShowUpload(false);
      onToast('Đã lưu đường dẫn ảnh mẫu vào kho.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu ảnh.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Kho hình ảnh mẫu &amp; WIP
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Ảnh tải từ máy tính / iPhone được lưu giữ chất lượng gốc trong Google Drive cá nhân của bạn.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowUpload((prev) => !prev)}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-medium px-4 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <ImagePlus className="w-4 h-4" />
          <span>Lưu ảnh mẫu mới</span>
        </button>
      </div>

      {/* Personal Google Drive Storage Strip */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <HardDrive className="w-4 h-4 text-indigo-700 dark:text-indigo-400 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {driveConnected
                ? 'Đã kết nối Google Drive cá nhân'
                : 'Kết nối Google Drive cá nhân để lưu & xem ảnh gốc'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {driveConnected
                ? `Mọi ảnh tải lên sẽ lưu trong thư mục "${KUMO_DRIVE_FOLDER_NAME}" trên Google Drive của bạn.`
                : driveRefCount > 0
                ? `Bạn có ${driveRefCount} ảnh đang lưu trên Google Drive. Kết nối lại phiên để hiển thị ảnh và tải thêm ảnh mới.`
                : `Ảnh sẽ được lưu giữ nguyên chất lượng vào thư mục "${KUMO_DRIVE_FOLDER_NAME}" trên Drive của bạn.`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {driveConnected ? (
            <a
              href={cachedFolder?.webViewLink || 'https://drive.google.com/drive/my-drive'}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Mở Google Drive</span>
              <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
            </a>
          ) : (
            <GoogleDriveConnectButton
              compact
              onConnected={() => onToast('Đã kết nối Google Drive cá nhân!')}
              onError={(msg) => onToast(msg)}
            />
          )}
        </div>
      </div>

      {/* Upload Drawer */}
      {showUpload && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Lưu ảnh mới vào Google Drive cá nhân
            </h2>
            <button
              type="button"
              onClick={() => setShowUpload(false)}
              className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 max-w-md">
            <button
              type="button"
              onClick={() => setUploadMode('file')}
              className={`min-h-[38px] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                uploadMode === 'file'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Lưu lên Google Drive
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('url')}
              className={`min-h-[38px] rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                uploadMode === 'url'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <LinkIcon className="w-3.5 h-3.5" />
              Dán link ảnh
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={selectedTaskId}
              onChange={(e) => {
                setSelectedTaskId(e.target.value);
                const found = tasks.find((t) => t.id === e.target.value);
                if (found?.characterName && !characterName) {
                  setCharacterName(found.characterName);
                }
              }}
              className="min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-800 dark:text-zinc-100"
            >
              <option value="">Không gắn đơn cụ thể (Moodboard chung)</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>

            <input
              type="text"
              maxLength={100}
              value={characterName}
              onChange={(e) => setCharacterName(e.target.value)}
              placeholder="Tên nhân vật (VD: Frieren)"
              className="min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-800 dark:text-zinc-100"
            />

            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as ReferenceKind)}
              className="min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-800 dark:text-zinc-100"
            >
              {Object.entries(REFERENCE_KIND_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <input
              type="text"
              maxLength={240}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Ghi chú góc mái, màu sắc..."
              className="min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-800 dark:text-zinc-100"
            />
          </div>

          {uploadMode === 'file' ? (
            <div className="pt-1 space-y-2.5">
              {!driveConnected ? (
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Kết nối Google Drive cá nhân trước khi chọn ảnh từ máy tính hoặc thư viện iPhone.
                  </p>
                  <GoogleDriveConnectButton
                    compact
                    onConnected={() => onToast('Đã kết nối Google Drive! Hãy chọn ảnh để tải lên.')}
                    onError={(msg) => onToast(msg)}
                  />
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      disabled={busy}
                      onChange={(e) => void handleFileUpload(e)}
                      className="block w-full text-xs text-zinc-600 dark:text-zinc-400 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-medium file:bg-indigo-700 file:text-white hover:file:bg-indigo-800 cursor-pointer disabled:opacity-60"
                    />
                    {busy && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-400 whitespace-nowrap shrink-0">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Đang tải lên Drive...
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Ảnh gốc (tối đa 15 MB) sẽ được lưu riêng tư trong thư mục &ldquo;{KUMO_DRIVE_FOLDER_NAME}&rdquo; trên Google Drive của bạn.
                  </p>
                </>
              )}
            </div>
          ) : (
            <form onSubmit={(e) => void handleUrlUpload(e)} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="url"
                required
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://..."
                className="flex-1 min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-xs text-zinc-800 dark:text-zinc-100"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[42px] px-5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-medium cursor-pointer"
              >
                {busy ? 'Đang lưu...' : 'Lưu vào kho'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 overflow-x-auto">
          {(['all', 'reference', 'wip', 'final'] as const).map((tab) => {
            const active = kindFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setKindFilter(tab)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {tab === 'all' ? 'Tất cả' : REFERENCE_KIND_LABELS[tab]}
              </button>
            );
          })}
        </div>

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm nhân vật, ghi chú..."
            className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
          />
        </div>
      </div>

      {/* Gallery Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-12 text-center space-y-3">
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Chưa có hình ảnh mẫu nào phù hợp
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
            Tải ảnh nhân vật từ thư viện iPhone/máy tính trực tiếp lên Google Drive cá nhân hoặc dán link Pinterest để đối chiếu nhanh.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filtered.map((img) => {
            const canRemove = isOwner || img.uploadedBy === currentUserUid;
            const driveId = extractDriveFileId(img.imageData, img.driveFileId);
            const driveLink = driveId ? getDriveWebViewUrl(driveId, img.driveWebViewLink) : null;

            return (
              <article
                key={img.id}
                className="group rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onInspectImage(img)}
                  className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-950 cursor-pointer"
                >
                  <SafeImage
                    src={img.imageData}
                    driveFileId={img.driveFileId}
                    alt={img.caption || img.characterName || 'Ảnh mẫu cosplay'}
                    fallbackLabel={img.characterName}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />
                  <span className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-lg bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <ZoomIn className="w-4 h-4" />
                  </span>
                </button>

                <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      <span className="font-medium text-indigo-700 dark:text-indigo-400">
                        {REFERENCE_KIND_LABELS[img.kind]}
                      </span>
                      {img.characterName && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{img.characterName}</span>
                        </>
                      )}
                      {driveId && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="text-emerald-700 dark:text-emerald-400">Google Drive</span>
                        </>
                      )}
                    </p>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 line-clamp-2 leading-snug">
                      {img.caption || 'Không có ghi chú'}
                    </p>
                    {img.taskTitle && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        Đơn: {img.taskTitle}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span className="truncate">Bởi {img.uploadedByName}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {driveLink && (
                        <a
                          href={driveLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Mở ảnh gốc trên Google Drive"
                          aria-label="Mở ảnh gốc trên Google Drive"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-indigo-700 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {canRemove && (
                        <button
                          type="button"
                          onClick={() => void onDeleteReference(img)}
                          aria-label="Xóa ảnh"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

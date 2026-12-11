import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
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
  exportLocalImagesBackup,
  formatBytesVN,
  getLocalVaultStats,
  importLocalImagesBackup,
  isLocalImageUri,
  subscribeLocalVault,
  type LocalVaultStats,
} from '../lib/localImageVault';
import { SafeImage } from './SafeImage';

interface GalleryViewProps {
  references: ReferenceImage[];
  tasks: CosplayTask[];
  currentUserUid: string;
  isOwner: boolean;
  onUploadLocalReference: (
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
    storageProvider?: 'local_device' | 'url' | 'firestore';
  }) => Promise<void>;
  onDeleteReference: (ref: ReferenceImage) => Promise<void>;
  onInspectImage: (img: ReferenceImage) => void;
  onToast: (msg: string) => void;
}

export const GalleryView: React.FC<GalleryViewProps> = ({
  references,
  tasks,
  currentUserUid,
  isOwner,
  onUploadLocalReference,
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
  const [transferBusy, setTransferBusy] = useState(false);
  const [vaultStats, setVaultStats] = useState<LocalVaultStats>({ count: 0, totalBytes: 0 });
  const fileRef = useRef<HTMLInputElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const refresh = () => {
      void getLocalVaultStats().then(setVaultStats);
    };
    refresh();
    return subscribeLocalVault(refresh);
  }, []);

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
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setBusy(true);
    try {
      const meta = resolveTaskMeta();
      for (const file of files) {
        await onUploadLocalReference(file, {
          ...meta,
          caption:
            files.length === 1
              ? caption.trim() || file.name.replace(/\.[^.]+$/, '')
              : caption.trim()
              ? `${caption.trim()} (${file.name.replace(/\.[^.]+$/, '')})`
              : file.name.replace(/\.[^.]+$/, ''),
          kind,
        });
      }
      setCaption('');
      setCharacterName('');
      setSelectedTaskId('');
      setShowUpload(false);
      onToast(
        files.length > 1
          ? `Đã lưu ${files.length} ảnh mẫu vào kho trên thiết bị của bạn.`
          : 'Đã lưu ảnh mẫu vào kho trên thiết bị của bạn.'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu ảnh lên thiết bị.');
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
      onToast('Đã lưu link ảnh mẫu (xem được trên mọi máy và trong Team).');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu ảnh.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportBackup = async () => {
    setTransferBusy(true);
    try {
      const count = await exportLocalImagesBackup();
      onToast(`Đã tải xuống gói sao lưu gồm ${count} ảnh!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể xuất gói sao lưu.');
    } finally {
      setTransferBusy(false);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTransferBusy(true);
    try {
      const count = await importLocalImagesBackup(file);
      onToast(`Đã khôi phục ${count} ảnh vào thiết bị này!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể nhập gói sao lưu.');
    } finally {
      setTransferBusy(false);
      if (importRef.current) importRef.current.value = '';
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
            Ảnh chọn từ máy tính / iPhone được lưu trực tiếp trong bộ nhớ máy của bạn (siêu nhanh, xem được offline). Dán link ảnh nếu cần xem chung với Team.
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

      {/* Device Image Vault Strip + Backup/Transfer */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <HardDrive className="w-4 h-4 text-indigo-700 dark:text-indigo-400 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Kho ảnh lưu trên thiết bị này ({vaultStats.count} ảnh · {formatBytesVN(vaultStats.totalBytes)})
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Đơn hàng, lịch Fes, ghi chú &amp; danh mục ảnh tự động đồng bộ khi đổi máy. Riêng file ảnh tải từ máy sẽ lưu tại đây (dùng nút bên cạnh nếu cần chép ảnh sang máy khác).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={transferBusy || vaultStats.count === 0}
            onClick={() => void handleExportBackup()}
            className="min-h-[38px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Sao lưu ảnh</span>
          </button>

          <label className="min-h-[38px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{transferBusy ? 'Đang xử lý...' : 'Nhập từ máy khác'}</span>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              disabled={transferBusy}
              onChange={(e) => void handleImportBackup(e)}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {/* Upload Drawer */}
      {showUpload && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Thêm ảnh mẫu mới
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
              Chọn từ máy / iPhone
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
              Dán link ảnh (Team)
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
            <div className="pt-1 space-y-2">
              <div className="flex items-center gap-3">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={busy}
                  onChange={(e) => void handleFileUpload(e)}
                  className="block w-full text-xs text-zinc-600 dark:text-zinc-400 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-medium file:bg-indigo-700 file:text-white hover:file:bg-indigo-800 cursor-pointer disabled:opacity-60"
                />
                {busy && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-400 whitespace-nowrap shrink-0">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Đang lưu...
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Có thể chọn nhiều ảnh cùng lúc. Ảnh được lưu sắc nét ngay trên thiết bị của bạn (không cần kết nối Google Drive).
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <form onSubmit={(e) => void handleUrlUpload(e)} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="url"
                  required
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://i.pinimg.com/..."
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
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Dán link ảnh từ Pinterest, Google Photos hoặc album web để cả Team và mọi thiết bị đều xem chung được.
              </p>
            </div>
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
            Chọn ảnh nhân vật từ thư viện iPhone/máy tính để lưu ngay trên máy của bạn hoặc dán link Pinterest để đối chiếu nhanh.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filtered.map((img) => {
            const canRemove = isOwner || img.uploadedBy === currentUserUid;
            const isLocal = isLocalImageUri(img.imageData);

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
                      {isLocal && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>Trên máy</span>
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
                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => void onDeleteReference(img)}
                        aria-label="Xóa ảnh"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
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

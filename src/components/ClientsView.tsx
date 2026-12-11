import React, { useMemo, useState } from 'react';
import {
  BookUser,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Pencil,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { CosplayTask, StudioClient } from '../types';
import { CATEGORY_LABELS, PAYMENT_STATUS_LABELS, STATUS_LABELS } from '../types';
import type { CreateClientInput } from '../lib/firestoreService';
import {
  formatCurrencyVN,
  formatShortDateVN,
  getRemainingBalance,
  resolvePaymentStatus,
} from '../lib/utils';

interface ClientsViewProps {
  clients: StudioClient[];
  tasks: CosplayTask[];
  currentUserUid: string;
  isOwner: boolean;
  onCreateClient: (input: CreateClientInput) => Promise<void>;
  onUpdateClient: (
    clientId: string,
    updates: Partial<
      Omit<StudioClient, 'id' | 'workspaceId' | 'createdBy' | 'createdAt' | 'updatedAt'>
    >
  ) => Promise<void>;
  onDeleteClient: (clientId: string) => Promise<void>;
  onSelectTask: (task: CosplayTask) => void;
  onCreateOrderForClient: (client: {
    name: string;
    headSize?: string;
    skinType?: string;
    lensNotes?: string;
  }) => void;
  onToast: (msg: string) => void;
}

interface MergedClientEntry {
  key: string;
  name: string;
  savedProfile: StudioClient | null;
  orders: CosplayTask[];
  totalSpent: number;
  pendingAmount: number;
  lastOrderDeadline: string;
}

function normalizeClientKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export const ClientsView: React.FC<ClientsViewProps> = ({
  clients,
  tasks,
  currentUserUid,
  isOwner,
  onCreateClient,
  onUpdateClient,
  onDeleteClient,
  onSelectTask,
  onCreateOrderForClient,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'saved' | 'from_orders'>('all');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add / Edit client drawer
  const [formOpen, setFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<StudioClient | null>(null);
  const [name, setName] = useState('');
  const [socialLink, setSocialLink] = useState('');
  const [phone, setPhone] = useState('');
  const [headSize, setHeadSize] = useState('');
  const [skinType, setSkinType] = useState('');
  const [lensNotes, setLensNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const mergedClients = useMemo<MergedClientEntry[]>(() => {
    const map = new Map<string, MergedClientEntry>();

    clients.forEach((cli) => {
      const key = normalizeClientKey(cli.name);
      map.set(key, {
        key,
        name: cli.name,
        savedProfile: cli,
        orders: [],
        totalSpent: 0,
        pendingAmount: 0,
        lastOrderDeadline: '',
      });
    });

    tasks.forEach((t) => {
      const rawName = (t.clientName || '').trim();
      if (!rawName) return;
      const key = normalizeClientKey(rawName);
      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          name: rawName,
          savedProfile: null,
          orders: [],
          totalSpent: 0,
          pendingAmount: 0,
          lastOrderDeadline: '',
        };
        map.set(key, entry);
      }
      entry.orders.push(t);
      const st = resolvePaymentStatus(t);
      if (st === 'paid') {
        entry.totalSpent += t.price || 0;
      } else if (st === 'deposit') {
        entry.totalSpent += t.deposit || 0;
        entry.pendingAmount += getRemainingBalance(t);
      } else if (st === 'unpaid') {
        entry.pendingAmount += getRemainingBalance(t);
      }
      if (!entry.lastOrderDeadline || t.deadline > entry.lastOrderDeadline) {
        entry.lastOrderDeadline = t.deadline;
      }
    });

    const list = Array.from(map.values());
    list.forEach((e) => {
      e.orders.sort((a, b) => new Date(b.deadline).getTime() - new Date(a.deadline).getTime());
    });
    return list.sort((a, b) => {
      if (b.orders.length !== a.orders.length) return b.orders.length - a.orders.length;
      return a.name.localeCompare(b.name, 'vi');
    });
  }, [clients, tasks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedClients.filter((entry) => {
      if (filterMode === 'saved' && !entry.savedProfile) return false;
      if (filterMode === 'from_orders' && entry.savedProfile) return false;
      if (!q) return true;
      const prof = entry.savedProfile;
      return (
        entry.name.toLowerCase().includes(q) ||
        (prof?.socialLink || '').toLowerCase().includes(q) ||
        (prof?.phone || '').toLowerCase().includes(q) ||
        (prof?.headSize || '').toLowerCase().includes(q) ||
        (prof?.skinType || '').toLowerCase().includes(q) ||
        (prof?.notes || '').toLowerCase().includes(q)
      );
    });
  }, [mergedClients, filterMode, search]);

  const stats = useMemo(() => {
    const totalClients = mergedClients.length;
    const savedCount = clients.length;
    const repeatCount = mergedClients.filter((c) => c.orders.length >= 2).length;
    const totalRevenue = mergedClients.reduce((s, c) => s + c.totalSpent, 0);
    return { totalClients, savedCount, repeatCount, totalRevenue };
  }, [mergedClients, clients]);

  const openAddForm = (presetName = '') => {
    setEditingClient(null);
    setName(presetName);
    setSocialLink('');
    setPhone('');
    setHeadSize('');
    setSkinType('');
    setLensNotes('');
    setNotes('');
    setFormOpen(true);
  };

  const openEditForm = (cli: StudioClient) => {
    setEditingClient(cli);
    setName(cli.name);
    setSocialLink(cli.socialLink);
    setPhone(cli.phone);
    setHeadSize(cli.headSize);
    setSkinType(cli.skinType);
    setLensNotes(cli.lensNotes);
    setNotes(cli.notes);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onToast('Vui lòng nhập tên khách hàng.');
      return;
    }
    setSaving(true);
    try {
      const payload: CreateClientInput = {
        name: name.trim(),
        socialLink: socialLink.trim(),
        phone: phone.trim(),
        headSize: headSize.trim(),
        skinType: skinType.trim(),
        lensNotes: lensNotes.trim(),
        notes: notes.trim(),
      };
      if (editingClient) {
        await onUpdateClient(editingClient.id, payload);
        onToast(`Đã cập nhật hồ sơ khách "${payload.name}".`);
      } else {
        await onCreateClient(payload);
        onToast(`Đã lưu khách quen "${payload.name}" vào sổ!`);
      }
      setFormOpen(false);
      setEditingClient(null);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể lưu thông tin khách.');
    } finally {
      setSaving(false);
    }
  };

  const formatSocialHref = (raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
    if (trimmed.includes('.')) return `https://${trimmed}`;
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
            Quản lý khách hàng &amp; Số đo cá nhân
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Sổ khách quen
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Tự gom lịch sử đơn theo tên khách, lưu link FB/Zalo, số đo vòng đầu và tone da/lens để lần sau tạo đơn tự điền sẵn.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAddForm()}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-medium px-4 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>Thêm khách quen</span>
        </button>
      </div>

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y sm:divide-y-0 divide-x-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800 overflow-hidden">
        <div className="p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Tổng số khách</p>
          <p className="mt-2 font-mono text-3xl font-bold text-zinc-900 dark:text-white">
            {stats.totalClients}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            gom từ đơn &amp; sổ lưu
          </p>
        </div>
        <div className="p-5 border-l border-zinc-200 dark:border-zinc-800 sm:border-l-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Đã lưu hồ sơ số đo</p>
          <p className="mt-2 font-mono text-3xl font-bold text-indigo-700 dark:text-indigo-400">
            {stats.savedCount}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            vòng đầu, da, lens, FB/Zalo
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Khách đặt từ 2 đơn</p>
          <p className="mt-2 font-mono text-3xl font-bold text-rose-600 dark:text-rose-400">
            {stats.repeatCount}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            khách quay lại thường xuyên
          </p>
        </div>
        <div className="p-5 border-l border-zinc-200 dark:border-zinc-800 sm:border-l-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Tổng đã thu từ khách</p>
          <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatCurrencyVN(stats.totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            đồng bộ trực tiếp Firebase
          </p>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 overflow-x-auto">
          {(
            [
              { key: 'all', label: `Tất cả (${mergedClients.length})` },
              { key: 'saved', label: `Đã lưu số đo (${stats.savedCount})` },
              {
                key: 'from_orders',
                label: `Chưa lưu hồ sơ (${Math.max(0, mergedClients.length - stats.savedCount)})`,
              },
            ] as const
          ).map((tab) => {
            const active = filterMode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterMode(tab.key)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên khách, vòng đầu, da, SĐT..."
            className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
          />
        </div>
      </div>

      {/* Client Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-12 text-center space-y-3">
          <BookUser className="w-7 h-7 text-zinc-400 mx-auto" />
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Chưa có khách hàng nào trong danh sách
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            Khi bạn tạo đơn có điền tên khách hoặc bấm &ldquo;Thêm khách quen&rdquo;, toàn bộ lịch sử đơn và số đo vòng đầu/da/lens của khách sẽ tự động tập hợp tại đây.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {filtered.map((entry) => {
            const prof = entry.savedProfile;
            const isExpanded = expandedKey === entry.key;
            const socialHref = prof ? formatSocialHref(prof.socialLink) : null;
            const canDelete = Boolean(prof && (isOwner || prof.createdBy === currentUserUid));

            return (
              <article
                key={entry.key}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4"
              >
                {/* Top Identity Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-display font-bold text-sm flex items-center justify-center shrink-0">
                      {entry.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white truncate">
                        {entry.name}
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                        {entry.orders.length} đơn · Đã thu {formatCurrencyVN(entry.totalSpent)}
                        {entry.pendingAmount > 0 && (
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">
                            {' '}· Còn thu {formatCurrencyVN(entry.pendingAmount)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {prof ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditForm(prof)}
                          title="Chỉnh sửa hồ sơ khách"
                          className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId(confirmDeleteId === prof.id ? null : prof.id)
                            }
                            title="Xóa hồ sơ khách khỏi sổ"
                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openAddForm(entry.name)}
                        className="min-h-[34px] px-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        + Lưu số đo
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Delete Confirm */}
                {prof && confirmDeleteId === prof.id && (
                  <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-red-700 dark:text-red-300">
                      Xóa hồ sơ số đo của khách này? (Các đơn hàng cũ vẫn giữ nguyên)
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === prof.id}
                        onClick={async () => {
                          setDeletingId(prof.id);
                          try {
                            await onDeleteClient(prof.id);
                            setConfirmDeleteId(null);
                            onToast(`Đã xóa hồ sơ khách "${prof.name}".`);
                          } finally {
                            setDeletingId(null);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                      >
                        {deletingId === prof.id ? '...' : 'Xóa'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Saved Fitting & Contact Details */}
                {prof && (
                  <div className="rounded-xl bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      {prof.headSize && (
                        <span className="text-zinc-700 dark:text-zinc-200">
                          <strong className="text-zinc-500 dark:text-zinc-400 font-medium">
                            Vòng đầu:
                          </strong>{' '}
                          {prof.headSize}
                        </span>
                      )}
                      {prof.skinType && (
                        <span className="text-zinc-700 dark:text-zinc-200">
                          <strong className="text-zinc-500 dark:text-zinc-400 font-medium">
                            Loại da / Tone:
                          </strong>{' '}
                          {prof.skinType}
                        </span>
                      )}
                      {prof.lensNotes && (
                        <span className="text-zinc-700 dark:text-zinc-200">
                          <strong className="text-zinc-500 dark:text-zinc-400 font-medium">
                            Lens / Mắt:
                          </strong>{' '}
                          {prof.lensNotes}
                        </span>
                      )}
                    </div>

                    {(prof.phone || prof.socialLink) && (
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {prof.phone && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(prof.phone);
                                onToast(`Đã sao chép SĐT / Zalo: ${prof.phone}`);
                              } catch {
                                onToast(prof.phone);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-400 hover:underline font-mono cursor-pointer"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{prof.phone}</span>
                          </button>
                        )}
                        {prof.socialLink &&
                          (socialHref ? (
                            <a
                              href={socialHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-400 hover:underline truncate max-w-[260px]"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span className="truncate">{prof.socialLink}</span>
                            </a>
                          ) : (
                            <span className="text-zinc-600 dark:text-zinc-400 truncate max-w-[260px]">
                              FB/Zalo: {prof.socialLink}
                            </span>
                          ))}
                      </div>
                    )}

                    {prof.notes && (
                      <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed pt-1 border-t border-zinc-200/70 dark:border-zinc-800 whitespace-pre-wrap">
                        {prof.notes}
                      </p>
                    )}
                  </div>
                )}

                {/* Bottom Actions */}
                <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onCreateOrderForClient({
                        name: entry.name,
                        headSize: prof?.headSize,
                        skinType: prof?.skinType,
                        lensNotes: prof?.lensNotes,
                      })
                    }
                    className="min-h-[36px] px-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tạo đơn cho khách này</span>
                  </button>

                  {entry.orders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandedKey(isExpanded ? null : entry.key)}
                      className="min-h-[36px] px-3 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Lịch sử {entry.orders.length} đơn</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {/* Expandable Order History */}
                {isExpanded && entry.orders.length > 0 && (
                  <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
                    {entry.orders.map((order) => {
                      const pStatus = resolvePaymentStatus(order);
                      return (
                        <button
                          key={order.id}
                          type="button"
                          onClick={() => onSelectTask(order)}
                          className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/40 rounded-lg px-2 -mx-2 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {order.title}
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {CATEGORY_LABELS[order.category]} · {STATUS_LABELS[order.status]} ·{' '}
                              {formatShortDateVN(order.deadline)}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              {formatCurrencyVN(order.price)}
                            </p>
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                              {PAYMENT_STATUS_LABELS[pStatus]}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Client Drawer */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-end"
          onClick={() => setFormOpen(false)}
        >
          <div
            className="w-full max-w-lg h-full bg-white dark:bg-zinc-900 border-l border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  Sổ khách quen · Tự điền sẵn khi tạo đơn mới
                </p>
                <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                  {editingClient ? 'Chỉnh sửa hồ sơ khách' : 'Lưu hồ sơ khách quen'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="flex-1 overflow-y-auto p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Tên khách hàng / Nickname *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Khánh Linh"
                  className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Link Facebook / IG / Zalo
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={socialLink}
                    onChange={(e) => setSocialLink(e.target.value)}
                    placeholder="https://fb.com/... hoặc @nickname"
                    className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Số điện thoại / Zalo
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="VD: 0901 234 567"
                    className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-xs font-mono text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Số đo vòng đầu (Wig)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={headSize}
                    onChange={(e) => setHeadSize(e.target.value)}
                    placeholder="VD: 55cm, mặt hơi tròn thích mái dài"
                    className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Loại da &amp; Tone nền (Makeup)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={skinType}
                    onChange={(e) => setSkinType(e.target.value)}
                    placeholder="VD: Da dầu vùng T, tone sáng trung tính"
                    className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Ghi chú Lens / Mắt (Độ cận, đường kính, dị ứng keo...)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={lensNotes}
                  onChange={(e) => setLensNotes(e.target.value)}
                  placeholder="VD: Cận 2.5 độ, đeo lens 14.0mm, mắt hay chảy nước mắt"
                  className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-xs text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Ghi chú chung / Địa chỉ hay ship
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Sở thích form tóc, khung giờ hay book, địa chỉ giao hộp wig..."
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3 text-xs text-zinc-900 dark:text-zinc-100 resize-none"
                />
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : editingClient ? 'Lưu thay đổi' : 'Lưu vào sổ khách'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Brush,
  Camera,
  Check,
  CheckCircle2,
  ListChecks,
  Loader2,
  Package,
  Plus,
  Scissors,
  Shirt,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
  Wand2,
} from 'lucide-react';
import type {
  ChecklistItem,
  CosplayTask,
  PaymentStatus,
  StudioClient,
  TaskCategory,
  TaskPriority,
  TaskStatus,
  WorkspaceMember,
} from '../types';
import {
  CATEGORY_DESCRIPTIONS,
  CATEGORY_LABELS,
  CHECKLIST_TEMPLATES,
  MAKEUP_SPEC_PRESETS,
  PAYMENT_STATUS_LABELS,
  PRIORITY_LABELS,
  WIG_SPEC_PRESETS,
} from '../types';
import type { CreateTaskInput } from '../lib/firestoreService';
import {
  formatCurrencyVN,
  generateSafeId,
  resolvePaymentStatus,
  toLocalDateTimeInput,
} from '../lib/utils';

import { SafeImage } from './SafeImage';

interface CreateOrderWizardProps {
  initialTask?: CosplayTask | null;
  defaultCategory?: TaskCategory;
  clients?: StudioClient[];
  prefillClient?: {
    name: string;
    headSize?: string;
    skinType?: string;
    lensNotes?: string;
  } | null;
  members: WorkspaceMember[];
  currentUserUid: string;
  currentUserName: string;
  defaultReminderHours: number;
  onUploadCoverToLocal?: (file: File) => Promise<string>;
  onCancel: () => void;
  onSwitchToEvents?: () => void;
  onSubmit: (data: CreateTaskInput) => Promise<void>;
}

const SERVICE_OPTIONS: {
  key: TaskCategory;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}[] = [
  { key: 'style_wig', icon: Scissors, accent: 'text-indigo-700 dark:text-indigo-400' },
  { key: 'makeup_test', icon: Brush, accent: 'text-rose-700 dark:text-rose-400' },
  { key: 'wig_makeup', icon: Sparkles, accent: 'text-violet-700 dark:text-violet-400' },
  { key: 'costume', icon: Shirt, accent: 'text-sky-700 dark:text-sky-400' },
  { key: 'prop', icon: Wand2, accent: 'text-amber-700 dark:text-amber-400' },
  { key: 'other', icon: Package, accent: 'text-zinc-600 dark:text-zinc-400' },
];

export const CreateOrderWizard: React.FC<CreateOrderWizardProps> = ({
  initialTask,
  defaultCategory = 'style_wig',
  clients = [],
  prefillClient = null,
  members,
  currentUserUid,
  currentUserName,
  defaultReminderHours,
  onUploadCoverToLocal,
  onCancel,
  onSwitchToEvents,
  onSubmit,
}) => {
  const defaultDeadline = toLocalDateTimeInput(new Date(Date.now() + 48 * 3_600_000));
  const initialCategory: TaskCategory = initialTask?.category || defaultCategory;

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Core
  const [category, setCategory] = useState<TaskCategory>(initialCategory);
  const [title, setTitle] = useState(initialTask?.title || '');
  const [characterName, setCharacterName] = useState(initialTask?.characterName || '');
  const [seriesName, setSeriesName] = useState(initialTask?.seriesName || '');
  const [clientName, setClientName] = useState(
    initialTask?.clientName || prefillClient?.name || ''
  );
  const [deadline, setDeadline] = useState(initialTask?.deadline || defaultDeadline);
  const [assigneeUid, setAssigneeUid] = useState(initialTask?.assigneeUid || currentUserUid);

  // Step 2: Wig / Makeup specs & notes
  const [wigSpecs, setWigSpecs] = useState(
    initialTask?.wigSpecs ||
      (prefillClient?.headSize ? `Vòng đầu ${prefillClient.headSize}` : '')
  );
  const [makeupSpecs, setMakeupSpecs] = useState(
    initialTask?.makeupSpecs ||
      [
        prefillClient?.skinType ? `Da: ${prefillClient.skinType}` : '',
        prefillClient?.lensNotes ? `Lens: ${prefillClient.lensNotes}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
  );
  const [notes, setNotes] = useState(initialTask?.notes || '');
  const [priority, setPriority] = useState<TaskPriority>(initialTask?.priority || 'high');
  const [reminderHoursBefore, setReminderHoursBefore] = useState(
    initialTask?.reminderHoursBefore || defaultReminderHours || 24
  );
  const [estimatedHours, setEstimatedHours] = useState(
    initialTask
      ? String(Math.round((initialTask.estimatedMinutes / 60) * 10) / 10)
      : initialCategory === 'makeup_test'
      ? '1.5'
      : initialCategory === 'wig_makeup'
      ? '4'
      : '3'
  );
  const [coverImage, setCoverImage] = useState(initialTask?.coverImage || '');

  // Step 3: Pricing, Payment & Checklist
  const [status, setStatus] = useState<TaskStatus>(
    initialTask?.status === 'archived' ? 'done' : initialTask?.status || 'todo'
  );
  const [price, setPrice] = useState(initialTask?.price ? String(initialTask.price) : '');
  const [deposit, setDeposit] = useState(initialTask?.deposit ? String(initialTask.deposit) : '');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(
    initialTask ? resolvePaymentStatus(initialTask) : 'unbilled'
  );
  const [paymentNote, setPaymentNote] = useState(initialTask?.paymentNote || '');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(() => {
    if (initialTask) return initialTask.checklist;
    return CHECKLIST_TEMPLATES[initialCategory].map((text, idx) => ({
      id: `init_${idx}`,
      text,
      done: false,
    }));
  });
  const [checklistTouched, setChecklistTouched] = useState(Boolean(initialTask));
  const [newCheckText, setNewCheckText] = useState('');

  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const coverFileRef = useRef<HTMLInputElement | null>(null);

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadCoverToLocal) return;
    setUploadingCover(true);
    setError(null);
    try {
      const localUri = await onUploadCoverToLocal(file);
      setCoverImage(localUri);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu ảnh bìa lên thiết bị.');
    } finally {
      setUploadingCover(false);
      if (coverFileRef.current) coverFileRef.current.value = '';
    }
  };

  const handleSelectCategory = (nextCat: TaskCategory) => {
    setCategory(nextCat);
    if (!checklistTouched) {
      setChecklist(
        CHECKLIST_TEMPLATES[nextCat].map((text, idx) => ({
          id: generateSafeId(`tpl${idx}`),
          text,
          done: false,
        }))
      );
    }
    if (!initialTask) {
      if (nextCat === 'makeup_test') setEstimatedHours('1.5');
      else if (nextCat === 'wig_makeup') setEstimatedHours('4');
      else if (nextCat === 'style_wig') setEstimatedHours('3');
    }
  };

  const applyQuickDeadline = (hoursFromNow: number, targetHour?: number) => {
    const d = new Date(Date.now() + hoursFromNow * 3_600_000);
    if (targetHour !== undefined) {
      d.setHours(targetHour, 0, 0, 0);
      if (d.getTime() < Date.now() + 30 * 60_000) {
        d.setDate(d.getDate() + 1);
      }
    }
    setDeadline(toLocalDateTimeInput(d));
  };

  const appendPreset = (
    current: string,
    setter: React.Dispatch<React.SetStateAction<string>>,
    preset: string,
    maxLen: number
  ) => {
    if (current.toLowerCase().includes(preset.toLowerCase())) return;
    const next = current.trim() ? `${current.trim()}, ${preset}` : preset;
    setter(next.slice(0, maxLen));
  };

  const handlePriceOrDepositChange = (nextPriceStr: string, nextDepositStr: string) => {
    setPrice(nextPriceStr);
    setDeposit(nextDepositStr);
    const p = parseInt(nextPriceStr.replace(/\D/g, ''), 10) || 0;
    const dep = parseInt(nextDepositStr.replace(/\D/g, ''), 10) || 0;
    if (paymentStatus !== 'free') {
      if (p <= 0) setPaymentStatus('unbilled');
      else if (dep >= p) setPaymentStatus('paid');
      else if (dep > 0) setPaymentStatus('deposit');
      else setPaymentStatus('unpaid');
    }
  };

  const handleAddChecklist = () => {
    const trimmed = newCheckText.trim();
    if (!trimmed || checklist.length >= 20) return;
    setChecklistTouched(true);
    setChecklist((prev) => [
      ...prev,
      { id: generateSafeId('chk'), text: trimmed.slice(0, 160), done: false },
    ]);
    setNewCheckText('');
  };

  const validateStep1 = () => {
    if (!title.trim() && !characterName.trim()) {
      setError('Hãy nhập tên công việc hoặc tên nhân vật để tạo đơn.');
      return false;
    }
    if (!deadline) {
      setError('Vui lòng chọn thời hạn deadline hoặc giờ hẹn.');
      return false;
    }
    setError(null);
    return true;
  };

  const handleFinalSubmit = async () => {
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const selectedMember = members.find((m) => m.uid === assigneeUid);
      const assigneeName =
        selectedMember?.displayName ||
        (assigneeUid === currentUserUid ? currentUserName : '');

      const resolvedTitle =
        title.trim() || `${CATEGORY_LABELS[category]} ${characterName.trim()}`;
      const numPrice = Math.max(0, parseInt(price.replace(/\D/g, ''), 10) || 0);
      const numDeposit = Math.max(0, parseInt(deposit.replace(/\D/g, ''), 10) || 0);

      await onSubmit({
        title: resolvedTitle,
        characterName: characterName.trim(),
        seriesName: seriesName.trim(),
        category,
        status,
        priority,
        deadline,
        reminderHoursBefore,
        clientName: clientName.trim(),
        wigSpecs: wigSpecs.trim(),
        makeupSpecs: makeupSpecs.trim(),
        notes: notes.trim(),
        estimatedMinutes: Math.max(0, Math.round((parseFloat(estimatedHours) || 0) * 60)),
        price: numPrice,
        deposit: paymentStatus === 'paid' && numPrice > 0 ? numPrice : numDeposit,
        paymentStatus,
        paymentNote: paymentNote.trim(),
        checklist,
        assigneeUid,
        assigneeName,
        coverImage: coverImage.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu đơn.');
    } finally {
      setSaving(false);
    }
  };

  const numPrice = parseInt(price.replace(/\D/g, ''), 10) || 0;
  const numDeposit = parseInt(deposit.replace(/\D/g, ''), 10) || 0;
  const remaining =
    paymentStatus === 'paid' || paymentStatus === 'free'
      ? 0
      : Math.max(0, numPrice - numDeposit);

  const showWigBlock = category === 'style_wig' || category === 'wig_makeup';
  const showMakeupBlock = category === 'makeup_test' || category === 'wig_makeup';

  const titlePlaceholder =
    category === 'makeup_test'
      ? 'VD: Makeup Cosplay Frieren đi Fes sáng Chủ Nhật'
      : category === 'wig_makeup'
      ? 'VD: Combo Style Wig + Makeup Raiden Shogun'
      : category === 'style_wig'
      ? 'VD: Style wig bạch kim tết bím + tỉa mái bay'
      : 'VD: Hoàn thiện giáp vai EVA & trâm cài tóc';

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header with Back Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Quay lại"
            className="min-w-[42px] min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
              {initialTask ? 'Chỉnh sửa đơn hàng' : 'Tạo đơn hàng / Công việc mới'}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
              Dành cho đơn Style Wig, Makeup, Trang phục hoặc Prop — chia 3 bước gọn gàng.
            </p>
          </div>
        </div>

        {!initialTask && onSwitchToEvents && (
          <button
            type="button"
            onClick={onSwitchToEvents}
            className="min-h-[38px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100/80 dark:hover:bg-rose-950/60 text-xs font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Thêm Lịch Fes / Shoot cá nhân &rarr;</span>
          </button>
        )}
      </div>

      {/* 3-Step Interactive Progress Bar */}
      <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-zinc-100/90 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
        {[
          { num: 1 as const, label: '1. Dịch vụ & Hạn' },
          { num: 2 as const, label: '2. Wig / Makeup' },
          { num: 3 as const, label: '3. Phí & Checklist' },
        ].map((item) => {
          const active = step === item.num;
          const completed = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => {
                if (item.num === 1 || validateStep1()) {
                  setStep(item.num);
                }
              }}
              className={`min-h-[42px] rounded-xl px-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-white dark:bg-zinc-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                  : completed
                  ? 'text-emerald-700 dark:text-emerald-400 hover:bg-white/60 dark:hover:bg-zinc-800/50'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {completed && <Check className="w-3.5 h-3.5 shrink-0" />}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Main Step Card */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-7 space-y-6">
        {/* ================= STEP 1 ================= */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Chọn loại công việc
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {SERVICE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = category === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleSelectCategory(opt.key)}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 dark:border-indigo-500'
                          : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-950/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Icon className={`w-4 h-4 ${opt.accent}`} />
                        {active && (
                          <CheckCircle2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                        )}
                      </div>
                      <p className="mt-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {CATEGORY_LABELS[opt.key]}
                      </p>
                      <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-snug">
                        {CATEGORY_DESCRIPTIONS[opt.key]}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Tên đơn / Công việc *
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={titlePlaceholder}
                  className="w-full min-h-[46px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30 focus:border-indigo-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Nhân vật
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={characterName}
                    onChange={(e) => setCharacterName(e.target.value)}
                    placeholder="VD: Frieren"
                    className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Series / Game
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={seriesName}
                    onChange={(e) => setSeriesName(e.target.value)}
                    placeholder="VD: Genshin Impact"
                    className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Khách hàng / Coser
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="VD: Khánh Linh / Cá nhân"
                    className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
                  />
                  {clients.length > 0 && (
                    <select
                      aria-label="Chọn nhanh từ Sổ khách quen"
                      defaultValue=""
                      onChange={(e) => {
                        const selected = clients.find((c) => c.id === e.target.value);
                        if (!selected) return;
                        setClientName(selected.name);
                        if (selected.headSize) {
                          const headTag = `Vòng đầu ${selected.headSize}`;
                          setWigSpecs((prev) =>
                            prev.toLowerCase().includes(selected.headSize.toLowerCase())
                              ? prev
                              : prev.trim()
                              ? `${prev.trim()}, ${headTag}`
                              : headTag
                          );
                        }
                        const mkParts = [
                          selected.skinType ? `Da: ${selected.skinType}` : '',
                          selected.lensNotes ? `Lens: ${selected.lensNotes}` : '',
                        ].filter(Boolean);
                        if (mkParts.length > 0) {
                          const mkAdd = mkParts.join(' · ');
                          setMakeupSpecs((prev) =>
                            prev.toLowerCase().includes(mkParts[0].toLowerCase())
                              ? prev
                              : prev.trim()
                              ? `${prev.trim()} · ${mkAdd}`
                              : mkAdd
                          );
                        }
                        e.target.value = '';
                      }}
                      className="mt-1.5 w-full min-h-[34px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-[11px] text-indigo-700 dark:text-indigo-300 font-medium cursor-pointer"
                    >
                      <option value="">Chọn nhanh từ Sổ khách quen ({clients.length})...</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.headSize ? ` · Đầu ${c.headSize}` : ''}
                          {c.skinType ? ` · ${c.skinType}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    {category === 'makeup_test'
                      ? 'Ngày & Giờ hẹn Makeup *'
                      : 'Hạn giao (Deadline) *'}
                  </label>
                  <input
                    type="datetime-local"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[
                      { label: 'Tối nay 18h', h: 0, fixedHour: 18 },
                      { label: 'Ngày mai', h: 24, fixedHour: 18 },
                      { label: '+3 ngày', h: 72, fixedHour: 18 },
                      { label: '+7 ngày', h: 168, fixedHour: 18 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => applyQuickDeadline(preset.h, preset.fixedHour)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Người phụ trách
                  </label>
                  <select
                    value={assigneeUid}
                    onChange={(e) => setAssigneeUid(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100"
                  >
                    {members.length === 0 ? (
                      <option value={currentUserUid}>{currentUserName}</option>
                    ) : (
                      members.map((m) => (
                        <option key={m.uid} value={m.uid}>
                          {m.displayName} {m.specialty ? `(${m.specialty})` : ''}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= STEP 2 ================= */}
        {step === 2 && (
          <div className="space-y-5">
            {showWigBlock && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Thông số Style Wig (Wig base, vòng đầu, chất tóc, keo cố định...)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={wigSpecs}
                  onChange={(e) => setWigSpecs(e.target.value)}
                  placeholder="VD: Wig base bạc 70cm, vòng đầu 55cm, tỉa mái ôm mặt, xịt keo Got2b..."
                  className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {WIG_SPEC_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => appendPreset(wigSpecs, setWigSpecs, preset, 240)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {showMakeupBlock && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-rose-700 dark:text-rose-400">
                  Thông số Makeup Cosplay (Tone mắt/môi, Lens, Mi giả, Da khách, Địa điểm...)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={makeupSpecs}
                  onChange={(e) => setMakeupSpecs(e.target.value)}
                  placeholder="VD: Tone mắt sắc sảo, lens đỏ 14.2mm khách tự mang, dán kích mí + mi tách sợi, makeup tại nhà khách lúc 6h30..."
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30 resize-y"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {MAKEUP_SPEC_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => appendPreset(makeupSpecs, setMakeupSpecs, preset, 300)}
                      className="px-2.5 py-1 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-[11px] font-medium text-rose-800 dark:text-rose-300 cursor-pointer"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!showWigBlock && !showMakeupBlock && (
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Thông số kỹ thuật / Kích thước / Vật liệu
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={wigSpecs}
                  onChange={(e) => setWigSpecs(e.target.value)}
                  placeholder="VD: Size M, EVA foam 5mm sơn giả đồng cổ, gắn nam châm..."
                  className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                Note yêu cầu chi tiết từ khách / team
              </label>
              <textarea
                rows={3}
                maxLength={2500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ghi chú góc chụp duyệt, dị ứng mỹ phẩm, thời gian nhận/trả đồ, địa chỉ giao..."
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30 resize-y"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Độ ưu tiên
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100"
                >
                  {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Nhắc trước deadline
                </label>
                <select
                  value={reminderHoursBefore}
                  onChange={(e) => setReminderHoursBefore(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm text-zinc-900 dark:text-zinc-100"
                >
                  <option value={2}>2 giờ</option>
                  <option value={6}>6 giờ</option>
                  <option value={12}>12 giờ</option>
                  <option value={24}>24 giờ (1 ngày)</option>
                  <option value={48}>48 giờ (2 ngày)</option>
                  <option value={72}>72 giờ (3 ngày)</option>
                  <option value={168}>7 ngày</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Dự kiến thời gian (giờ)
                </label>
                <input
                  type="number"
                  min="0"
                  max="500"
                  step="0.5"
                  value={estimatedHours}
                  onChange={(e) => setEstimatedHours(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Ảnh bìa đại diện (chọn từ máy/iPhone hoặc dán link — tùy chọn)
              </label>

              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                <input
                  type="text"
                  maxLength={500}
                  value={coverImage}
                  onChange={(e) => setCoverImage(e.target.value)}
                  placeholder="https://... hoặc bấm Chọn từ máy"
                  className="flex-1 min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100"
                />

                {onUploadCoverToLocal && (
                  <label className="min-h-[44px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0">
                    {uploadingCover ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    )}
                    <span>{uploadingCover ? 'Đang lưu...' : 'Chọn từ máy'}</span>
                    <input
                      ref={coverFileRef}
                      type="file"
                      accept="image/*"
                      disabled={uploadingCover}
                      onChange={(e) => void handleCoverFileChange(e)}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>

              {coverImage && (
                <div className="flex items-center gap-3 pt-1">
                  <div className="w-20 h-14 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950 shrink-0">
                    <SafeImage
                      src={coverImage}
                      alt="Xem trước ảnh bìa"
                      compact
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate">
                      {coverImage.startsWith('localimg://')
                        ? 'Ảnh bìa lưu trên máy (thông tin đơn vẫn đồng bộ mọi máy)'
                        : 'Ảnh bìa từ đường dẫn URL'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCoverImage('')}
                      className="text-[11px] text-red-600 dark:text-red-400 hover:underline cursor-pointer mt-0.5"
                    >
                      Gỡ ảnh bìa
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= STEP 3 ================= */}
        {step === 3 && (
          <div className="space-y-6">
            {/* Billing & Payment Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                  Chi phí &amp; Trạng thái tính phí
                </h2>
                {numPrice > 0 && (
                  <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                    Còn thu: {formatCurrencyVN(remaining)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    Tổng giá đơn (VNĐ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={price}
                    onChange={(e) => handlePriceOrDepositChange(e.target.value, deposit)}
                    placeholder="VD: 450000 (để trống nếu chưa chốt giá)"
                    className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    Khách đã cọc / Trả trước (VNĐ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={deposit}
                    onChange={(e) => handlePriceOrDepositChange(price, e.target.value)}
                    placeholder="VD: 200000"
                    className="w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  Trạng thái thanh toán
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(['unbilled', 'unpaid', 'deposit', 'paid', 'free'] as PaymentStatus[]).map(
                    (pst) => {
                      const active = paymentStatus === pst;
                      return (
                        <button
                          key={pst}
                          type="button"
                          onClick={() => setPaymentStatus(pst)}
                          className={`min-h-[38px] px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {PAYMENT_STATUS_LABELS[pst]}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    Ghi chú thanh toán (tùy chọn)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    placeholder="VD: Đã cọc Vietcombank, thu phần còn lại khi giao"
                    className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    Trạng thái quy trình ban đầu
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100"
                  >
                    <option value="todo">Chờ nhận / Lên lịch</option>
                    <option value="in_progress">Đang thực hiện</option>
                    <option value="review">Chờ khách duyệt</option>
                    <option value="done">Đã hoàn thành</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Checklist Section */}
            <div className="pt-5 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <ListChecks className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                  Checklist quy trình ({checklist.length}/20)
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setChecklistTouched(false);
                    setChecklist(
                      CHECKLIST_TEMPLATES[category].map((text, idx) => ({
                        id: generateSafeId(`tpl${idx}`),
                        text,
                        done: false,
                      }))
                    );
                  }}
                  className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Đặt lại mẫu {CATEGORY_LABELS[category]}
                </button>
              </div>

              <div className="space-y-2">
                {checklist.map((item, idx) => (
                  <div key={item.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={() => {
                        setChecklistTouched(true);
                        setChecklist((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, done: !c.done } : c))
                        );
                      }}
                      className="w-4 h-4 rounded border-zinc-300 dark:border-zinc-700 text-indigo-700"
                    />
                    <input
                      type="text"
                      maxLength={160}
                      value={item.text}
                      onChange={(e) => {
                        setChecklistTouched(true);
                        setChecklist((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, text: e.target.value } : c))
                        );
                      }}
                      className="flex-1 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 text-xs text-zinc-800 dark:text-zinc-200"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setChecklistTouched(true);
                        setChecklist((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      aria-label="Xóa bước"
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {checklist.length < 20 && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={160}
                    value={newCheckText}
                    onChange={(e) => setNewCheckText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChecklist();
                      }
                    }}
                    placeholder="Thêm bước thực hiện mới..."
                    className="flex-1 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-xs text-zinc-900 dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={handleAddChecklist}
                    className="min-h-[40px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Wizard Footer Navigation */}
        <div className="pt-5 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Quay lại bước {step - 1}
              </button>
            ) : (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Hủy
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {step < 3 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinalSubmit()}
                className="min-h-[44px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-medium text-zinc-800 dark:text-zinc-100 whitespace-nowrap cursor-pointer"
              >
                {saving ? 'Đang lưu...' : initialTask ? 'Lưu ngay' : 'Tạo nhanh ngay'}
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 1 && !validateStep1()) return;
                  setStep((s) => (s === 1 ? 2 : 3));
                }}
                className="min-h-[44px] px-5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <span>{step === 1 ? 'Tiếp: Wig / Makeup' : 'Tiếp: Phí & Checklist'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinalSubmit()}
                className="min-h-[44px] px-6 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Đang lưu...'
                    : initialTask
                    ? 'Lưu cập nhật'
                    : 'Hoàn tất tạo đơn'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

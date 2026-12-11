import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  HardDrive,
  Images,
  KanbanSquare,
  LayoutDashboard,
  Loader2,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  connectGoogleDrive,
  db,
  getDriveAccessToken,
  handleFirestoreError,
  isDriveConnected,
  OperationType,
  signOutUser,
  subscribeDriveConnection,
} from './lib/firebase';
import {
  clearDriveLocalCaches,
  deleteDriveFile,
  extractDriveFileId,
  getDriveWebViewUrl,
  uploadImageToGoogleDrive,
} from './lib/googleDriveService';
import {
  addReferenceImage,
  createEvent,
  createTask,
  createTeamWorkspace,
  deleteEvent,
  deleteReferenceImage,
  deleteTask,
  ensureUserAndPersonalWorkspace,
  joinTeamByInviteCode,
  removeWorkspaceMember,
  seedStarterCosplayData,
  updateEventFields,
  updateMemberRole,
  updateOwnSpecialty,
  updateTaskFields,
  updateUserPreferences,
  type CreateTaskInput,
} from './lib/firestoreService';
import { resolvePaymentStatus, toLocalDateInput } from './lib/utils';
import { useDeadlineNotifications } from './hooks/usePWAInstall';
import type {
  ActiveTab,
  CosplayEvent,
  CosplayTask,
  EventType,
  PaymentStatus,
  ReferenceImage,
  ReferenceKind,
  TaskCategory,
  TaskStatus,
  TeamActivity,
  UserMembership,
  UserProfile,
  Workspace,
  WorkspaceMember,
} from './types';
import { PAYMENT_STATUS_LABELS, REFERENCE_KIND_LABELS, STATUS_LABELS } from './types';
import { AuthView } from './components/AuthView';
import { CompletedOrdersView } from './components/CompletedOrdersView';
import { CreateOrderWizard } from './components/CreateOrderWizard';
import { DeadlinesView } from './components/DeadlinesView';
import { EventsCalendarView } from './components/EventsCalendarView';
import { GalleryView } from './components/GalleryView';
import { GoogleDriveConnectButton } from './components/GoogleDriveConnectButton';
import { OverviewView, TasksBoardView } from './components/OverviewAndBoard';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RemindersSettingsView } from './components/RemindersSettingsView';
import { SafeImage } from './components/SafeImage';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { TeamView } from './components/TeamView';

const NAV_ITEMS: {
  key: Exclude<ActiveTab, 'create'>;
  label: string;
  shortLabel: string;
  section: 'work' | 'personal' | 'tools';
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'overview', label: 'Tổng quan', shortLabel: 'Tổng quan', section: 'work', icon: LayoutDashboard },
  { key: 'tasks', label: 'Đơn hàng & Công việc', shortLabel: 'Đơn hàng', section: 'work', icon: KanbanSquare },
  { key: 'events', label: 'Lịch Fes & Shoot', shortLabel: 'Fes/Shoot', section: 'personal', icon: CalendarDays },
  { key: 'completed', label: 'Hoàn thành & Phí', shortLabel: 'Đối soát', section: 'work', icon: CheckCircle2 },
  { key: 'deadlines', label: 'Đếm ngược hạn', shortLabel: 'Deadline', section: 'tools', icon: Clock },
  { key: 'gallery', label: 'Kho ảnh mẫu', shortLabel: 'Ảnh mẫu', section: 'tools', icon: Images },
  { key: 'team', label: 'Team & Chia sẻ', shortLabel: 'Team', section: 'tools', icon: Users },
  { key: 'reminders', label: 'Nhắc nhở & Cài đặt', shortLabel: 'Cài đặt', section: 'tools', icon: Bell },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [tasks, setTasks] = useState<CosplayTask[]>([]);
  const [events, setEvents] = useState<CosplayEvent[]>([]);
  const [references, setReferences] = useState<ReferenceImage[]>([]);
  const [activities, setActivities] = useState<TeamActivity[]>([]);
  const [initializing, setInitializing] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [previousTab, setPreviousTab] = useState<Exclude<ActiveTab, 'create'>>('overview');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [editingTask, setEditingTask] = useState<CosplayTask | null>(null);
  const [wizardPresetCategory, setWizardPresetCategory] = useState<TaskCategory>('style_wig');
  const [pendingEventFormType, setPendingEventFormType] = useState<EventType | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [inspectedImage, setInspectedImage] = useState<ReferenceImage | null>(null);
  const [pendingDeleteRef, setPendingDeleteRef] = useState<ReferenceImage | null>(null);
  const [deletingRefBusy, setDeletingRefBusy] = useState(false);
  const [driveConnected, setDriveConnected] = useState(() => isDriveConnected());
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    setDriveConnected(isDriveConnected());
    return subscribeDriveConnection((connected) => {
      setDriveConnected(connected);
    });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Live 1-second local clock for ticking countdowns
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        clearDriveLocalCaches();
        setProfile(null);
        setMemberships([]);
        setActiveWorkspace(null);
        setMembers([]);
        setTasks([]);
        setEvents([]);
        setReferences([]);
        setActivities([]);
        setPendingDeleteRef(null);
        setInspectedImage(null);
      }
    });
    return unsub;
  }, []);

  // Bootstrap user profile & personal workspace on first sign-in
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    setInitializing(true);
    ensureUserAndPersonalWorkspace(user)
      .then((prof) => {
        if (!cancelled) {
          setProfile(prof);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      })
      .finally(() => {
        if (!cancelled) setInitializing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid]);

  // Subscribe to user profile + memberships
  useEffect(() => {
    if (!authReady || !uid) return;

    const userPath = `users/${uid}`;
    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, userPath);
        } catch (err) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    );

    const membershipsPath = `users/${uid}/memberships`;
    const unsubMemberships = onSnapshot(
      query(collection(db, 'users', uid, 'memberships'), limit(20)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserMembership);
        setMemberships(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, membershipsPath);
        } catch (err) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    );

    return () => {
      unsubProfile();
      unsubMemberships();
    };
  }, [authReady, uid]);

  // Sync light / dark theme class on <html>
  useEffect(() => {
    const isDark = profile?.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
  }, [profile?.theme]);

  const activeWorkspaceId = profile?.activeWorkspaceId || memberships[0]?.workspaceId || '';

  // Subscribe to active workspace, members, tasks, references, and live activities
  useEffect(() => {
    if (!authReady || !uid || !activeWorkspaceId) return;

    const wsPath = `workspaces/${activeWorkspaceId}`;
    const unsubWs = onSnapshot(
      doc(db, 'workspaces', activeWorkspaceId),
      (snap) => {
        if (snap.exists()) {
          setActiveWorkspace({ id: snap.id, ...(snap.data() as Omit<Workspace, 'id'>) });
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, wsPath);
        } catch (err) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    );

    const membersPath = `workspaces/${activeWorkspaceId}/members`;
    const unsubMembers = onSnapshot(
      query(collection(db, 'workspaces', activeWorkspaceId, 'members'), limit(30)),
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as WorkspaceMember));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, membersPath);
        } catch (err) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    );

    const tasksPath = `workspaces/${activeWorkspaceId}/tasks`;
    const unsubTasks = onSnapshot(
      query(
        collection(db, 'workspaces', activeWorkspaceId, 'tasks'),
        orderBy('deadline', 'asc'),
        limit(100)
      ),
      (snap) => {
        setTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CosplayTask, 'id'>) })));
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, tasksPath);
        } catch (err) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    );

    const refsPath = `workspaces/${activeWorkspaceId}/references`;
    const unsubRefs = onSnapshot(
      query(
        collection(db, 'workspaces', activeWorkspaceId, 'references'),
        orderBy('createdAt', 'desc'),
        limit(60)
      ),
      (snap) => {
        setReferences(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReferenceImage, 'id'>) }))
        );
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, refsPath);
        } catch (err) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    );

    const eventsPath = `workspaces/${activeWorkspaceId}/events`;
    const unsubEvents = onSnapshot(
      query(
        collection(db, 'workspaces', activeWorkspaceId, 'events'),
        orderBy('eventDate', 'asc'),
        limit(100)
      ),
      (snap) => {
        setEvents(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CosplayEvent, 'id'>) }))
        );
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, eventsPath);
        } catch (err) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    );

    const actPath = `workspaces/${activeWorkspaceId}/activities`;
    const unsubActivities = onSnapshot(
      query(
        collection(db, 'workspaces', activeWorkspaceId, 'activities'),
        orderBy('createdAt', 'desc'),
        limit(30)
      ),
      (snap) => {
        setActivities(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeamActivity, 'id'>) }))
        );
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, actPath);
        } catch (err) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    );

    return () => {
      unsubWs();
      unsubMembers();
      unsubTasks();
      unsubEvents();
      unsubRefs();
      unsubActivities();
    };
  }, [authReady, uid, activeWorkspaceId]);

  const {
    permission,
    badgeSupported,
    urgentTasks,
    urgentCount,
    requestPermission,
    sendTestNotification,
  } = useDeadlineNotifications(tasks, profile?.enableBrowserAlerts ?? true, nowMs);

  const pendingBillingCount = useMemo(() => {
    return tasks.filter((t) => {
      if (t.status !== 'done' && t.status !== 'archived') return false;
      const st = resolvePaymentStatus(t);
      return st !== 'paid' && st !== 'free';
    }).length;
  }, [tasks]);

  const upcomingEventsCount = useMemo(() => {
    const todayStr = toLocalDateInput(new Date(nowMs));
    return events.filter(
      (e) =>
        e.status !== 'cancelled' &&
        e.status !== 'done' &&
        (e.endDate || e.eventDate) >= todayStr
    ).length;
  }, [events, nowMs]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  const selectedTaskReferences = useMemo(
    () => (selectedTask ? references.filter((r) => r.taskId === selectedTask.id) : []),
    [references, selectedTask]
  );

  const isWorkspaceOwner = activeWorkspace?.ownerId === user?.uid;

  const openCreateWizard = (presetCategory?: TaskCategory, taskToEdit?: CosplayTask | null) => {
    if (activeTab !== 'create') {
      setPreviousTab(activeTab);
    }
    setEditingTask(taskToEdit || null);
    setWizardPresetCategory(taskToEdit?.category || presetCategory || 'style_wig');
    setSelectedTaskId(null);
    setActiveTab('create');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEventCreator = (presetType: EventType = 'fes') => {
    setSelectedTaskId(null);
    setPendingEventFormType(presetType);
    setActiveTab('events');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Loading gate
  if (!authReady || (user && initializing && !profile)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F7F5] dark:bg-zinc-950 gap-3 text-zinc-600 dark:text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-700 dark:text-indigo-400" />
        <p className="text-xs font-medium">Đang đồng bộ không gian Kumo Atelier...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthView />
        <OfflineIndicator />
      </>
    );
  }

  const handleSaveTask = async (input: CreateTaskInput) => {
    if (!activeWorkspaceId) return;
    if (editingTask) {
      await updateTaskFields(
        activeWorkspaceId,
        editingTask.id,
        {
          title: input.title,
          characterName: input.characterName,
          seriesName: input.seriesName,
          category: input.category,
          status: input.status,
          priority: input.priority,
          deadline: input.deadline,
          reminderHoursBefore: input.reminderHoursBefore,
          clientName: input.clientName,
          wigSpecs: input.wigSpecs,
          makeupSpecs: input.makeupSpecs || '',
          notes: input.notes,
          estimatedMinutes: input.estimatedMinutes,
          price: input.price,
          deposit: input.deposit,
          paymentStatus: input.paymentStatus,
          paymentNote: input.paymentNote || '',
          paymentConfirmedAt:
            input.paymentStatus === 'paid'
              ? editingTask.paymentConfirmedAt || new Date().toISOString()
              : '',
          checklist: input.checklist,
          assigneeUid: input.assigneeUid,
          assigneeName: input.assigneeName,
          coverImage: input.coverImage || '',
        },
        {
          user,
          taskTitle: input.title,
          action: `Đã cập nhật thông tin đơn "${input.title}"`,
        }
      );
      showToast('Đã lưu thay đổi đơn.');
    } else {
      await createTask(activeWorkspaceId, user, input);
      showToast('Đã tạo đơn mới thành công.');
    }
    setEditingTask(null);
    setActiveTab(previousTab === 'completed' ? 'tasks' : previousTab);
  };

  const handleQuickStatusChange = async (task: CosplayTask, nextStatus: TaskStatus) => {
    if (!activeWorkspaceId) return;
    await updateTaskFields(
      activeWorkspaceId,
      task.id,
      { status: nextStatus },
      {
        user,
        taskTitle: task.title,
        action: `Chuyển "${task.title}" sang ${STATUS_LABELS[nextStatus]}`,
      }
    );
    if (nextStatus === 'done') {
      const pStatus = resolvePaymentStatus(task);
      showToast(
        pStatus === 'paid' || pStatus === 'free'
          ? 'Đã hoàn thành đơn!'
          : 'Đã chuyển sang Hoàn thành — mở mục Đối soát phí để xác nhận thanh toán.'
      );
    } else {
      showToast(`Đã chuyển sang "${STATUS_LABELS[nextStatus]}".`);
    }
  };

  const handleConfirmPayment = async (
    task: CosplayTask,
    updates: {
      price: number;
      deposit: number;
      paymentStatus: PaymentStatus;
      paymentNote: string;
    }
  ) => {
    if (!activeWorkspaceId) return;
    await updateTaskFields(
      activeWorkspaceId,
      task.id,
      {
        price: updates.price,
        deposit: updates.deposit,
        paymentStatus: updates.paymentStatus,
        paymentNote: updates.paymentNote,
        paymentConfirmedAt: updates.paymentStatus === 'paid' ? new Date().toISOString() : '',
      },
      {
        user,
        taskTitle: task.title,
        action: `Cập nhật thanh toán "${task.title}": ${PAYMENT_STATUS_LABELS[updates.paymentStatus]}`,
      }
    );
  };

  const handleSeedStarter = async () => {
    if (!activeWorkspaceId) return;
    setSeeding(true);
    try {
      await seedStarterCosplayData(activeWorkspaceId, user);
      showToast('Đã nạp 4 đơn mẫu (Wig, Makeup Cosplay & 1 đơn chờ đối soát phí)!');
    } finally {
      setSeeding(false);
    }
  };

  const ensureDriveToken = async (): Promise<string> => {
    const existing = getDriveAccessToken();
    if (existing) return existing;
    return connectGoogleDrive();
  };

  const handleUploadDriveReference = async (
    file: File,
    meta: {
      taskId: string;
      taskTitle: string;
      characterName: string;
      caption: string;
      kind: ReferenceKind;
    }
  ) => {
    if (!activeWorkspaceId) return;
    const accessToken = await ensureDriveToken();
    const label = [meta.characterName, meta.caption].filter(Boolean).join(' - ') || meta.taskTitle;
    const uploaded = await uploadImageToGoogleDrive(file, {
      accessToken,
      uid: user.uid,
      label,
    });

    await addReferenceImage(activeWorkspaceId, user, {
      taskId: meta.taskId,
      taskTitle: meta.taskTitle,
      characterName: meta.characterName,
      caption: meta.caption,
      kind: meta.kind,
      imageData: uploaded.uri,
      storageProvider: 'google_drive',
      driveFileId: uploaded.fileId,
      driveWebViewLink: uploaded.webViewLink,
      driveFileName: uploaded.fileName,
    });
  };

  const handleUploadCoverToDrive = async (file: File, label?: string): Promise<string> => {
    const accessToken = await ensureDriveToken();
    const uploaded = await uploadImageToGoogleDrive(file, {
      accessToken,
      uid: user.uid,
      label: label || 'Cover',
    });
    showToast('Đã tải ảnh bìa lên Google Drive cá nhân!');
    return uploaded.uri;
  };

  const handleRequestDeleteReference = (refImg: ReferenceImage) => {
    const driveId = extractDriveFileId(refImg.imageData, refImg.driveFileId);
    if (driveId) {
      // Explicit user confirmation required before deleting any Google Drive file
      setPendingDeleteRef(refImg);
      return;
    }
    if (!activeWorkspaceId) return;
    void deleteReferenceImage(activeWorkspaceId, refImg.id, refImg.taskId || undefined)
      .then(() => showToast('Đã xóa ảnh mẫu.'))
      .catch((err) => showToast(err instanceof Error ? err.message : 'Không thể xóa ảnh mẫu.'));
  };

  const handleConfirmDeleteDriveReference = async (alsoDeleteFromDrive: boolean) => {
    if (!pendingDeleteRef || !activeWorkspaceId) return;
    setDeletingRefBusy(true);
    try {
      const driveId = extractDriveFileId(pendingDeleteRef.imageData, pendingDeleteRef.driveFileId);
      const isUploader = pendingDeleteRef.uploadedBy === user.uid;

      if (alsoDeleteFromDrive && driveId && isUploader) {
        const accessToken = await ensureDriveToken();
        await deleteDriveFile(driveId, accessToken);
      }

      await deleteReferenceImage(
        activeWorkspaceId,
        pendingDeleteRef.id,
        pendingDeleteRef.taskId || undefined
      );

      if (inspectedImage?.id === pendingDeleteRef.id) {
        setInspectedImage(null);
      }

      showToast(
        alsoDeleteFromDrive && isUploader
          ? 'Đã xóa ảnh khỏi kho ứng dụng và Google Drive cá nhân.'
          : 'Đã gỡ ảnh khỏi kho ứng dụng (tệp trên Google Drive vẫn được giữ nguyên).'
      );
      setPendingDeleteRef(null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể xóa tệp trên Google Drive lúc này.'
      );
    } finally {
      setDeletingRefBusy(false);
    }
  };

  const currentNavTitle =
    activeTab === 'create'
      ? editingTask
        ? 'Chỉnh sửa đơn'
        : 'Tạo đơn mới'
      : NAV_ITEMS.find((n) => n.key === activeTab)?.label;

  return (
    <div className="min-h-screen bg-[#F7F7F5] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:flex-col w-64 shrink-0 border-r border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-zinc-200/80 dark:border-zinc-800">
          <span className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-white whitespace-nowrap">
            Kumo Atelier
          </span>
        </div>

        {/* Workspace selector */}
        <div className="px-4 pt-4 pb-2">
          <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-2 mb-1.5">
            Không gian làm việc
          </label>
          <select
            value={activeWorkspaceId}
            onChange={(e) => {
              setSelectedTaskId(null);
              void updateUserPreferences(user.uid, { activeWorkspaceId: e.target.value });
            }}
            className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-[#F7F7F5] dark:bg-zinc-950 px-3 text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-600/30"
          >
            {memberships.map((ms) => (
              <option key={ms.workspaceId} value={ms.workspaceId}>
                {ms.workspaceName} {ms.isPersonal ? '(Cá nhân)' : '(Team)'}
              </option>
            ))}
          </select>
        </div>

        {/* Navigation Links (Grouped: Work Orders vs Personal Events vs Studio Tools) */}
        <nav className="flex-1 px-3 py-3 space-y-4 overflow-y-auto">
          {(
            [
              { id: 'work', title: 'Công việc & Đơn hàng' },
              { id: 'personal', title: 'Sự kiện cá nhân' },
              { id: 'tools', title: 'Tiện ích & Cài đặt' },
            ] as const
          ).map((group) => (
            <div key={group.id} className="space-y-1">
              <p className="px-3 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                {group.title}
              </p>
              {NAV_ITEMS.filter((n) => n.section === group.id).map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                const badgeNum =
                  item.key === 'reminders'
                    ? urgentCount
                    : item.key === 'completed'
                    ? pendingBillingCount
                    : item.key === 'events'
                    ? upcomingEventsCount
                    : 0;

                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveTab(item.key)}
                    className={`w-full min-h-[40px] px-3 rounded-xl flex items-center justify-between gap-3 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? item.key === 'events'
                          ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                          : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {badgeNum > 0 && (
                      <span
                        className={`font-mono text-xs font-semibold ${
                          item.key === 'reminders'
                            ? 'text-red-600 dark:text-red-400'
                            : item.key === 'events'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {badgeNum}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer: PWA Install + User */}
        <div className="p-4 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => setActiveTab('reminders')}
            className="w-full flex items-center gap-2.5 text-left rounded-xl p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Người dùng'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-xs font-bold shrink-0">
                {(user.displayName || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {profile?.displayName || user.displayName}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                Cài đặt &amp; Thông báo
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Sticky Top Bar */}
        <header className="sticky top-0 z-30 h-14 sm:h-16 px-4 sm:px-8 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="md:hidden font-display text-base font-bold tracking-tight text-zinc-900 dark:text-white whitespace-nowrap shrink-0">
              Kumo Atelier
            </span>
            <div className="hidden md:flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 truncate">
              <span className="truncate">{activeWorkspace?.name || 'Studio'}</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {currentNavTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('gallery')}
              aria-label="Kho ảnh mẫu"
              className="md:hidden min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Images className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('team')}
              aria-label="Team"
              className="md:hidden min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Users className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('reminders')}
              aria-label="Mở nhắc nhở"
              className="md:hidden min-w-[38px] min-h-[38px] relative flex items-center justify-center rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {urgentCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-red-600 text-[9px] font-mono font-bold text-white flex items-center justify-center">
                  {urgentCount}
                </span>
              )}
            </button>

            {activeTab !== 'events' && (
              <button
                type="button"
                onClick={() => openEventCreator('fes')}
                className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-zinc-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-medium px-3 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Lịch Fes/Shoot</span>
              </button>
            )}

            {activeTab !== 'create' && (
              <button
                type="button"
                onClick={() => openCreateWizard('style_wig')}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-medium px-3.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo đơn</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-8 pb-24 md:pb-10">
          {activeTab === 'overview' && (
            <OverviewView
              workspaceName={activeWorkspace?.name || 'Studio cá nhân'}
              tasks={tasks}
              events={events}
              references={references}
              nowMs={nowMs}
              urgentCount={urgentCount}
              pendingBillingCount={pendingBillingCount}
              seeding={seeding}
              onCreateTask={(cat) => openCreateWizard(cat)}
              onCreateEvent={(type) => openEventCreator(type)}
              onSeedStarter={handleSeedStarter}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'tasks' && (
            <TasksBoardView
              tasks={tasks}
              nowMs={nowMs}
              onCreateTask={(cat) => openCreateWizard(cat)}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onQuickStatusChange={handleQuickStatusChange}
              onOpenCompleted={() => setActiveTab('completed')}
            />
          )}

          {activeTab === 'events' && (
            <EventsCalendarView
              key={pendingEventFormType ? `open-${pendingEventFormType}` : 'events-view'}
              events={events}
              tasks={tasks}
              nowMs={nowMs}
              currentUserUid={user.uid}
              isOwner={isWorkspaceOwner}
              defaultReminderHours={profile?.notifyBeforeHours || 24}
              initialOpenFormType={pendingEventFormType}
              onClearInitialForm={() => setPendingEventFormType(null)}
              onCreateEvent={async (input) => {
                if (!activeWorkspaceId) return;
                await createEvent(activeWorkspaceId, user, input);
              }}
              onUpdateEvent={async (eventId, updates) => {
                if (!activeWorkspaceId) return;
                await updateEventFields(activeWorkspaceId, eventId, updates);
              }}
              onDeleteEvent={async (eventId) => {
                if (!activeWorkspaceId) return;
                await deleteEvent(activeWorkspaceId, eventId);
              }}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onToast={showToast}
            />
          )}

          {activeTab === 'create' && (
            <CreateOrderWizard
              key={editingTask ? editingTask.id : `new-${wizardPresetCategory}`}
              initialTask={editingTask}
              defaultCategory={wizardPresetCategory}
              members={members}
              currentUserUid={user.uid}
              currentUserName={profile?.displayName || user.displayName || 'Stylist'}
              defaultReminderHours={profile?.notifyBeforeHours || 24}
              driveConnected={driveConnected}
              onUploadCoverToDrive={handleUploadCoverToDrive}
              onCancel={() => {
                setEditingTask(null);
                setActiveTab(previousTab);
              }}
              onSwitchToEvents={() => {
                setEditingTask(null);
                openEventCreator('fes');
              }}
              onSubmit={handleSaveTask}
            />
          )}

          {activeTab === 'completed' && (
            <CompletedOrdersView
              tasks={tasks}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onConfirmPayment={handleConfirmPayment}
              onReopenTask={async (task) => {
                await handleQuickStatusChange(task, 'in_progress');
              }}
              onToast={showToast}
            />
          )}

          {activeTab === 'deadlines' && (
            <DeadlinesView
              tasks={tasks}
              nowMs={nowMs}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onToast={showToast}
            />
          )}

          {activeTab === 'gallery' && (
            <GalleryView
              references={references}
              tasks={tasks}
              currentUserUid={user.uid}
              isOwner={isWorkspaceOwner}
              driveConnected={driveConnected}
              onUploadDriveReference={handleUploadDriveReference}
              onAddReference={async (input) => {
                if (!activeWorkspaceId) return;
                await addReferenceImage(activeWorkspaceId, user, input);
              }}
              onDeleteReference={handleRequestDeleteReference}
              onInspectImage={(img) => setInspectedImage(img)}
              onToast={showToast}
            />
          )}

          {activeTab === 'team' && (
            <TeamView
              activeWorkspace={activeWorkspace}
              memberships={memberships}
              members={members}
              tasks={tasks}
              activities={activities}
              currentUserUid={user.uid}
              nowMs={nowMs}
              onSwitchWorkspace={async (wsId) => {
                setSelectedTaskId(null);
                await updateUserPreferences(user.uid, { activeWorkspaceId: wsId });
                showToast('Đã chuyển không gian làm việc.');
              }}
              onCreateTeam={async (name, desc) => {
                await createTeamWorkspace(user, name, desc);
              }}
              onJoinTeam={async (code, specialty) => {
                await joinTeamByInviteCode(user, code, specialty);
              }}
              onUpdateRole={async (memberUid, role, specialty) => {
                if (!activeWorkspaceId) return;
                await updateMemberRole(activeWorkspaceId, memberUid, role, specialty);
                showToast('Đã cập nhật vai trò thành viên.');
              }}
              onUpdateMySpecialty={async (specialty) => {
                if (!activeWorkspaceId) return;
                await updateOwnSpecialty(activeWorkspaceId, user, specialty);
              }}
              onRemoveMember={async (memberUid) => {
                if (!activeWorkspaceId) return;
                await removeWorkspaceMember(activeWorkspaceId, memberUid);
                showToast('Đã xóa thành viên khỏi nhóm.');
              }}
              onToast={showToast}
            />
          )}

          {activeTab === 'reminders' && (
            <RemindersSettingsView
              profile={profile}
              urgentTasks={urgentTasks}
              urgentCount={urgentCount}
              permission={permission}
              badgeSupported={badgeSupported}
              driveConnected={driveConnected}
              nowMs={nowMs}
              onRequestPermission={requestPermission}
              onSendTestNotification={sendTestNotification}
              onUpdatePrefs={async (updates) => {
                await updateUserPreferences(user.uid, updates);
              }}
              onSelectTask={(t) => setSelectedTaskId(t.id)}
              onSignOut={async () => {
                clearDriveLocalCaches();
                await signOutUser();
              }}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Thumb Zone: Tổng quan, Đơn hàng, Fes/Shoot, Đối soát, Deadline) */}
      <nav
        aria-label="Điều hướng chính"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-14">
          {NAV_ITEMS.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            const showDotCount = item.key === 'completed' && pendingBillingCount > 0;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active
                    ? item.key === 'events'
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-indigo-700 dark:text-indigo-400'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                {showDotCount && (
                  <span className="absolute top-1.5 right-3 min-w-[14px] h-[14px] px-1 rounded-full bg-amber-500 text-[9px] font-mono font-bold text-white flex items-center justify-center">
                    {pendingBillingCount}
                  </span>
                )}
                <span className="text-[10px] font-medium tracking-tight leading-none">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Task Detail Drawer */}
      {selectedTask && (
        <TaskDetailDrawer
          task={selectedTask}
          references={selectedTaskReferences}
          nowMs={nowMs}
          canDelete={isWorkspaceOwner || selectedTask.createdBy === user.uid}
          canEditAll={isWorkspaceOwner || selectedTask.createdBy === user.uid}
          driveConnected={driveConnected}
          onClose={() => setSelectedTaskId(null)}
          onEdit={() => openCreateWizard(selectedTask.category, selectedTask)}
          onDelete={async () => {
            if (!activeWorkspaceId) return;
            await deleteTask(activeWorkspaceId, selectedTask.id);
            showToast('Đã xóa công việc.');
          }}
          onUpdateStatus={async (st) => {
            await handleQuickStatusChange(selectedTask, st);
          }}
          onUpdateChecklist={async (nextChecklist) => {
            if (!activeWorkspaceId) return;
            await updateTaskFields(activeWorkspaceId, selectedTask.id, {
              checklist: nextChecklist,
            });
          }}
          onSaveTrackedMinutes={async (nextMinutes) => {
            if (!activeWorkspaceId) return;
            await updateTaskFields(activeWorkspaceId, selectedTask.id, {
              trackedMinutes: nextMinutes,
            });
          }}
          onSaveNotes={async (nextNotes) => {
            if (!activeWorkspaceId) return;
            await updateTaskFields(activeWorkspaceId, selectedTask.id, {
              notes: nextNotes,
            });
          }}
          onQuickConfirmPaid={async (nextStatus) => {
            await handleConfirmPayment(selectedTask, {
              price: nextStatus === 'free' ? 0 : selectedTask.price,
              deposit: nextStatus === 'paid' ? selectedTask.price : 0,
              paymentStatus: nextStatus,
              paymentNote:
                selectedTask.paymentNote ||
                (nextStatus === 'paid' ? 'Đã xác nhận thanh toán đủ' : 'Đơn nội bộ / miễn phí'),
            });
            showToast(
              nextStatus === 'paid'
                ? 'Đã xác nhận thu đủ phí cho đơn!'
                : 'Đã đánh dấu đơn miễn phí / nội bộ.'
            );
          }}
          onUploadDriveReference={async (file, meta) => {
            await handleUploadDriveReference(file, {
              taskId: selectedTask.id,
              taskTitle: selectedTask.title,
              characterName: selectedTask.characterName,
              caption: meta.caption,
              kind: meta.kind,
            });
          }}
          onAddReference={async (input) => {
            if (!activeWorkspaceId) return;
            await addReferenceImage(activeWorkspaceId, user, {
              taskId: selectedTask.id,
              taskTitle: selectedTask.title,
              characterName: selectedTask.characterName,
              ...input,
            });
          }}
          onDeleteReference={handleRequestDeleteReference}
          onInspectImage={(img) => setInspectedImage(img)}
          onToast={showToast}
        />
      )}

      {/* Fullscreen Lightbox for Reference Image Inspection */}
      {inspectedImage && (() => {
        const driveId = extractDriveFileId(inspectedImage.imageData, inspectedImage.driveFileId);
        const driveLink = driveId
          ? getDriveWebViewUrl(driveId, inspectedImage.driveWebViewLink)
          : null;

        return (
          <div
            className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setInspectedImage(null)}
          >
            <div
              className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center gap-3"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setInspectedImage(null)}
                aria-label="Đóng ảnh phóng to"
                className="self-end min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="w-full max-h-[70vh] flex items-center justify-center overflow-hidden rounded-2xl bg-zinc-950">
                <SafeImage
                  src={inspectedImage.imageData}
                  driveFileId={inspectedImage.driveFileId}
                  alt={inspectedImage.caption || inspectedImage.characterName}
                  className="max-h-[70vh] min-h-[220px] min-w-[260px] w-auto object-contain"
                />
              </div>
              <div className="text-center text-white space-y-2">
                <div>
                  <p className="text-sm font-medium">
                    {REFERENCE_KIND_LABELS[inspectedImage.kind]}
                    {inspectedImage.characterName ? ` · ${inspectedImage.characterName}` : ''}
                    {driveId ? ' · Google Drive' : ''}
                  </p>
                  {inspectedImage.caption && (
                    <p className="text-xs text-zinc-300 mt-0.5">{inspectedImage.caption}</p>
                  )}
                </div>

                {driveLink && (
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    {!driveConnected && (
                      <GoogleDriveConnectButton
                        compact
                        label="Kết nối Google Drive để xem ảnh"
                        onConnected={() => showToast('Đã kết nối Google Drive cá nhân!')}
                        onError={(msg) => showToast(msg)}
                      />
                    )}
                    <a
                      href={driveLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <span>Mở ảnh gốc trên Google Drive</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Explicit Confirmation Modal Before Deleting a Google Drive File */}
      {pendingDeleteRef && (
        <div
          className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deletingRefBusy && setPendingDeleteRef(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                  Xác nhận xóa ảnh trên Google Drive
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {pendingDeleteRef.uploadedBy === user.uid
                    ? 'Ảnh này đang được lưu trên Google Drive cá nhân của bạn. Vui lòng chọn cách bạn muốn xóa:'
                    : `Ảnh này được lưu trên Google Drive cá nhân của ${pendingDeleteRef.uploadedByName}. Thao tác này chỉ gỡ liên kết khỏi kho làm việc và không xóa tệp trên Drive của thành viên đó.`}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3.5 space-y-1">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="truncate">
                  {pendingDeleteRef.driveFileName || pendingDeleteRef.caption || 'Ảnh mẫu cosplay'}
                </span>
              </p>
              {pendingDeleteRef.characterName && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Nhân vật: {pendingDeleteRef.characterName}
                  {pendingDeleteRef.taskTitle ? ` · Đơn: ${pendingDeleteRef.taskTitle}` : ''}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 pt-1">
              {pendingDeleteRef.uploadedBy === user.uid ? (
                <>
                  <button
                    type="button"
                    disabled={deletingRefBusy}
                    onClick={() => void handleConfirmDeleteDriveReference(true)}
                    className="w-full min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {deletingRefBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Xóa vĩnh viễn khỏi Google Drive &amp; Ứng dụng</span>
                  </button>
                  <button
                    type="button"
                    disabled={deletingRefBusy}
                    onClick={() => void handleConfirmDeleteDriveReference(false)}
                    className="w-full min-h-[40px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    Chỉ gỡ khỏi ứng dụng (giữ tệp trên Google Drive)
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={deletingRefBusy}
                  onClick={() => void handleConfirmDeleteDriveReference(false)}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {deletingRefBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Gỡ ảnh khỏi kho làm việc</span>
                </button>
              )}
              <button
                type="button"
                disabled={deletingRefBusy}
                onClick={() => setPendingDeleteRef(null)}
                className="w-full min-h-[38px] px-4 rounded-xl text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                Hủy bỏ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transient Feedback Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 max-w-sm rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 px-4 py-3 text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

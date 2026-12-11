import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  generateInviteCode,
  generateSafeId,
  sanitizeChecklist,
  toLocalDateInput,
  toLocalDateTimeInput,
  truncateString,
} from './utils';
import type {
  ChecklistItem,
  CosplayEvent,
  CosplayTask,
  EventStatus,
  EventType,
  MemberRole,
  PaymentStatus,
  ReferenceKind,
  StudioClient,
  TaskCategory,
  TaskPriority,
  TaskStatus,
  UserProfile,
} from '../types';
import { CHECKLIST_TEMPLATES, EVENT_PACKING_TEMPLATES, STUDIO_ASSETS } from '../types';

export async function ensureUserAndPersonalWorkspace(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      return existing;
    }

    const personalWsId = `ws_${user.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`;
    const inviteCode = generateInviteCode();
    const displayName = truncateString(user.displayName || 'Cosplay Stylist', 80) || 'Cosplay Stylist';
    const email = truncateString(user.email || '', 160);
    const photoURL = truncateString(user.photoURL || '', 500);

    const batch = writeBatch(db);

    const profileData = {
      uid: user.uid,
      displayName,
      email,
      photoURL,
      activeWorkspaceId: personalWsId,
      notifyBeforeHours: 24,
      enableBrowserAlerts: true,
      theme: 'light' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    batch.set(userRef, profileData);

    batch.set(doc(db, 'workspaces', personalWsId), {
      name: 'Studio cá nhân',
      description: 'Không gian quản lý đơn style wig và lịch cosplay cá nhân.',
      ownerId: user.uid,
      inviteCode,
      isPersonal: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', personalWsId, 'members', user.uid), {
      uid: user.uid,
      displayName,
      photoURL,
      role: 'owner',
      specialty: 'Wig Stylist',
      inviteCode,
      joinedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', user.uid, 'memberships', personalWsId), {
      workspaceId: personalWsId,
      workspaceName: 'Studio cá nhân',
      inviteCode,
      role: 'owner',
      isPersonal: true,
      joinedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      ...profileData,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'activeWorkspaceId'
      | 'notifyBeforeHours'
      | 'enableBrowserAlerts'
      | 'theme'
      | 'displayName'
      | 'bankId'
      | 'bankAccount'
      | 'bankOwner'
      | 'studioDisplayName'
      | 'confirmTemplateNote'
    >
  >
) {
  const path = `users/${uid}`;
  try {
    const sanitized: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.activeWorkspaceId !== undefined) {
      sanitized.activeWorkspaceId = truncateString(updates.activeWorkspaceId, 128);
    }
    if (updates.notifyBeforeHours !== undefined) {
      sanitized.notifyBeforeHours = Math.min(168, Math.max(1, Number(updates.notifyBeforeHours) || 24));
    }
    if (updates.enableBrowserAlerts !== undefined) {
      sanitized.enableBrowserAlerts = Boolean(updates.enableBrowserAlerts);
    }
    if (updates.theme !== undefined) {
      sanitized.theme = updates.theme === 'dark' ? 'dark' : 'light';
    }
    if (updates.displayName !== undefined && updates.displayName.trim()) {
      sanitized.displayName = truncateString(updates.displayName, 80);
    }
    if (updates.bankId !== undefined) {
      sanitized.bankId = truncateString(updates.bankId, 32).toUpperCase();
    }
    if (updates.bankAccount !== undefined) {
      sanitized.bankAccount = truncateString(updates.bankAccount, 40);
    }
    if (updates.bankOwner !== undefined) {
      sanitized.bankOwner = truncateString(updates.bankOwner, 80);
    }
    if (updates.studioDisplayName !== undefined) {
      sanitized.studioDisplayName = truncateString(updates.studioDisplayName, 80);
    }
    if (updates.confirmTemplateNote !== undefined) {
      sanitized.confirmTemplateNote = truncateString(updates.confirmTemplateNote, 400);
    }
    await updateDoc(doc(db, 'users', uid), sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createTeamWorkspace(
  user: User,
  name: string,
  description: string
): Promise<{ workspaceId: string; inviteCode: string }> {
  const wsId = generateSafeId('team');
  const inviteCode = generateInviteCode();
  const cleanName = truncateString(name, 80) || 'Team Cosplay';
  const cleanDesc = truncateString(description, 300);
  const displayName = truncateString(user.displayName || 'Stylist', 80) || 'Stylist';
  const photoURL = truncateString(user.photoURL || '', 500);

  const path = `workspaces/${wsId}`;
  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'workspaces', wsId), {
      name: cleanName,
      description: cleanDesc,
      ownerId: user.uid,
      inviteCode,
      isPersonal: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', wsId, 'members', user.uid), {
      uid: user.uid,
      displayName,
      photoURL,
      role: 'owner',
      specialty: 'Trưởng nhóm',
      inviteCode,
      joinedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', user.uid, 'memberships', wsId), {
      workspaceId: wsId,
      workspaceName: cleanName,
      inviteCode,
      role: 'owner',
      isPersonal: false,
      joinedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'invites', inviteCode), {
      workspaceId: wsId,
      workspaceName: cleanName,
      createdBy: user.uid,
      active: true,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', user.uid), {
      activeWorkspaceId: wsId,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { workspaceId: wsId, inviteCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinTeamByInviteCode(
  user: User,
  rawCode: string,
  specialty: string
): Promise<{ workspaceId: string; workspaceName: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(code)) {
    throw new Error('Mã mời phải gồm 6 ký tự chữ in hoa hoặc số.');
  }

  const invitePath = `invites/${code}`;
  let inviteData: { workspaceId: string; workspaceName: string; active: boolean } | null = null;
  try {
    const inviteSnap = await getDoc(doc(db, 'invites', code));
    if (!inviteSnap.exists()) {
      throw new Error('Không tìm thấy nhóm với mã mời này.');
    }
    const raw = inviteSnap.data() as { workspaceId: string; workspaceName: string; active: boolean };
    if (!raw.active) {
      throw new Error('Mã mời này đã ngừng hoạt động.');
    }
    inviteData = raw;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Không tìm thấy') || error.message.includes('ngừng hoạt động'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, invitePath);
  }

  const { workspaceId, workspaceName } = inviteData!;
  const memberPath = `workspaces/${workspaceId}/members/${user.uid}`;

  try {
    const existingMembership = await getDoc(doc(db, 'users', user.uid, 'memberships', workspaceId));
    if (existingMembership.exists()) {
      await updateUserPreferences(user.uid, { activeWorkspaceId: workspaceId });
      return { workspaceId, workspaceName };
    }

    const displayName = truncateString(user.displayName || 'Thành viên', 80) || 'Thành viên';
    const photoURL = truncateString(user.photoURL || '', 500);
    const cleanSpecialty = truncateString(specialty || 'Hỗ trợ Cosplay', 60);

    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'members', user.uid), {
      uid: user.uid,
      displayName,
      photoURL,
      role: 'member',
      specialty: cleanSpecialty,
      inviteCode: code,
      joinedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', user.uid, 'memberships', workspaceId), {
      workspaceId,
      workspaceName: truncateString(workspaceName, 80),
      inviteCode: code,
      role: 'member',
      isPersonal: false,
      joinedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', user.uid), {
      activeWorkspaceId: workspaceId,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    await logTeamActivity(
      workspaceId,
      user,
      '',
      workspaceName,
      `Đã tham gia nhóm với vai trò ${cleanSpecialty}`
    );

    return { workspaceId, workspaceName };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, memberPath);
  }
}

export async function updateMemberRole(
  workspaceId: string,
  memberUid: string,
  role: Extract<MemberRole, 'stylist' | 'member'>,
  specialty: string
) {
  const path = `workspaces/${workspaceId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'members', memberUid), {
      role,
      specialty: truncateString(specialty, 60),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOwnSpecialty(
  workspaceId: string,
  user: User,
  specialty: string
) {
  const path = `workspaces/${workspaceId}/members/${user.uid}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'members', user.uid), {
      displayName: truncateString(user.displayName || 'Stylist', 80) || 'Stylist',
      photoURL: truncateString(user.photoURL || '', 500),
      specialty: truncateString(specialty, 60),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeWorkspaceMember(workspaceId: string, memberUid: string) {
  const path = `workspaces/${workspaceId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateTaskInput {
  title: string;
  characterName: string;
  seriesName: string;
  category: TaskCategory;
  status: TaskStatus;
  priority: TaskPriority;
  deadline: string;
  reminderHoursBefore: number;
  clientName: string;
  wigSpecs: string;
  makeupSpecs?: string;
  notes: string;
  estimatedMinutes: number;
  price: number;
  deposit: number;
  paymentStatus?: PaymentStatus;
  paymentNote?: string;
  checklist: ChecklistItem[];
  assigneeUid: string;
  assigneeName: string;
  coverImage?: string;
}

export async function createTask(
  workspaceId: string,
  user: User,
  input: CreateTaskInput
): Promise<string> {
  const taskId = generateSafeId('task');
  const path = `workspaces/${workspaceId}/tasks/${taskId}`;
  const cleanTitle = truncateString(input.title, 140) || 'Công việc mới';
  const safePrice = Math.min(1000000000, Math.max(0, Number(input.price) || 0));
  const safeDeposit = Math.min(1000000000, Math.max(0, Number(input.deposit) || 0));
  const derivedPayment: PaymentStatus =
    input.paymentStatus ||
    (safePrice <= 0
      ? 'unbilled'
      : safeDeposit >= safePrice
      ? 'paid'
      : safeDeposit > 0
      ? 'deposit'
      : 'unpaid');

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'tasks', taskId), {
      workspaceId,
      title: cleanTitle,
      characterName: truncateString(input.characterName, 100),
      seriesName: truncateString(input.seriesName, 100),
      category: input.category,
      status: input.status === 'archived' ? 'todo' : input.status,
      priority: input.priority,
      deadline: truncateString(input.deadline, 40),
      reminderHoursBefore: Math.min(168, Math.max(1, Number(input.reminderHoursBefore) || 24)),
      clientName: truncateString(input.clientName, 80),
      wigSpecs: truncateString(input.wigSpecs, 240),
      makeupSpecs: truncateString(input.makeupSpecs || '', 300),
      notes: truncateString(input.notes, 2500),
      estimatedMinutes: Math.min(100000, Math.max(0, Number(input.estimatedMinutes) || 0)),
      trackedMinutes: 0,
      price: safePrice,
      deposit: safeDeposit,
      paymentStatus: derivedPayment,
      paymentNote: truncateString(input.paymentNote || '', 200),
      paymentConfirmedAt: derivedPayment === 'paid' ? new Date().toISOString() : '',
      checklist: sanitizeChecklist(input.checklist),
      assigneeUid: truncateString(input.assigneeUid, 128),
      assigneeName: truncateString(input.assigneeName, 80),
      coverImage: truncateString(input.coverImage || '', 500),
      refCount: 0,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await logTeamActivity(
      workspaceId,
      user,
      taskId,
      cleanTitle,
      `Đã tạo công việc mới: ${cleanTitle}`
    );

    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskFields(
  workspaceId: string,
  taskId: string,
  updates: Partial<
    Omit<CosplayTask, 'id' | 'workspaceId' | 'createdBy' | 'createdAt' | 'updatedAt'>
  >,
  activity?: { user: User; taskTitle: string; action: string }
) {
  const path = `workspaces/${workspaceId}/tasks/${taskId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };

    if (updates.title !== undefined && updates.title.trim()) {
      payload.title = truncateString(updates.title, 140);
    }
    if (updates.characterName !== undefined) {
      payload.characterName = truncateString(updates.characterName, 100);
    }
    if (updates.seriesName !== undefined) {
      payload.seriesName = truncateString(updates.seriesName, 100);
    }
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.priority !== undefined) payload.priority = updates.priority;
    if (updates.deadline !== undefined) payload.deadline = truncateString(updates.deadline, 40);
    if (updates.reminderHoursBefore !== undefined) {
      payload.reminderHoursBefore = Math.min(168, Math.max(1, Number(updates.reminderHoursBefore) || 24));
    }
    if (updates.clientName !== undefined) payload.clientName = truncateString(updates.clientName, 80);
    if (updates.wigSpecs !== undefined) payload.wigSpecs = truncateString(updates.wigSpecs, 240);
    if (updates.makeupSpecs !== undefined) payload.makeupSpecs = truncateString(updates.makeupSpecs, 300);
    if (updates.notes !== undefined) payload.notes = truncateString(updates.notes, 2500);
    if (updates.estimatedMinutes !== undefined) {
      payload.estimatedMinutes = Math.min(100000, Math.max(0, Number(updates.estimatedMinutes) || 0));
    }
    if (updates.trackedMinutes !== undefined) {
      payload.trackedMinutes = Math.min(100000, Math.max(0, Number(updates.trackedMinutes) || 0));
    }
    if (updates.price !== undefined) {
      payload.price = Math.min(1000000000, Math.max(0, Number(updates.price) || 0));
    }
    if (updates.deposit !== undefined) {
      payload.deposit = Math.min(1000000000, Math.max(0, Number(updates.deposit) || 0));
    }
    if (updates.paymentStatus !== undefined) payload.paymentStatus = updates.paymentStatus;
    if (updates.paymentNote !== undefined) payload.paymentNote = truncateString(updates.paymentNote, 200);
    if (updates.paymentConfirmedAt !== undefined) {
      payload.paymentConfirmedAt = truncateString(updates.paymentConfirmedAt, 40);
    }
    if (updates.checklist !== undefined) {
      payload.checklist = sanitizeChecklist(updates.checklist);
    }
    if (updates.assigneeUid !== undefined) payload.assigneeUid = truncateString(updates.assigneeUid, 128);
    if (updates.assigneeName !== undefined) payload.assigneeName = truncateString(updates.assigneeName, 80);
    if (updates.coverImage !== undefined) payload.coverImage = truncateString(updates.coverImage, 500);

    await updateDoc(doc(db, 'workspaces', workspaceId, 'tasks', taskId), payload);

    if (activity) {
      await logTeamActivity(
        workspaceId,
        activity.user,
        taskId,
        activity.taskTitle,
        activity.action
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(workspaceId: string, taskId: string) {
  const path = `workspaces/${workspaceId}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateEventInput {
  eventType: EventType;
  title: string;
  eventDate: string;
  endDate?: string;
  startTime?: string;
  location?: string;
  characterName?: string;
  seriesName?: string;
  roleOrPlan?: string;
  companions?: string;
  dayNote?: string;
  status?: EventStatus;
  reminderHoursBefore?: number;
  packingChecklist?: ChecklistItem[];
}

export async function createEvent(
  workspaceId: string,
  user: User,
  input: CreateEventInput
): Promise<string> {
  const eventId = generateSafeId('evt');
  const path = `workspaces/${workspaceId}/events/${eventId}`;
  const cleanTitle = truncateString(input.title, 140) || 'Sự kiện cosplay';
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(input.eventDate)
    ? input.eventDate
    : toLocalDateInput(new Date());
  const cleanEndDate =
    input.endDate && /^\d{4}-\d{2}-\d{2}$/.test(input.endDate) && input.endDate >= cleanDate
      ? input.endDate
      : '';
  const cleanTime =
    input.startTime && /^\d{2}:\d{2}$/.test(input.startTime) ? input.startTime : '';

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'events', eventId), {
      workspaceId,
      eventType: input.eventType,
      title: cleanTitle,
      eventDate: cleanDate,
      endDate: cleanEndDate,
      startTime: cleanTime,
      location: truncateString(input.location || '', 160),
      characterName: truncateString(input.characterName || '', 100),
      seriesName: truncateString(input.seriesName || '', 100),
      roleOrPlan: truncateString(input.roleOrPlan || '', 160),
      companions: truncateString(input.companions || '', 160),
      dayNote: truncateString(input.dayNote || '', 2000),
      status: input.status || 'planned',
      reminderHoursBefore: Math.min(168, Math.max(1, Number(input.reminderHoursBefore) || 24)),
      packingChecklist: sanitizeChecklist(input.packingChecklist || []),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return eventId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEventFields(
  workspaceId: string,
  eventId: string,
  updates: Partial<
    Omit<CosplayEvent, 'id' | 'workspaceId' | 'createdBy' | 'createdAt' | 'updatedAt'>
  >
) {
  const path = `workspaces/${workspaceId}/events/${eventId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.eventType !== undefined) payload.eventType = updates.eventType;
    if (updates.title !== undefined && updates.title.trim()) {
      payload.title = truncateString(updates.title, 140);
    }
    if (updates.eventDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(updates.eventDate)) {
      payload.eventDate = updates.eventDate;
    }
    if (updates.endDate !== undefined) {
      payload.endDate =
        updates.endDate && /^\d{4}-\d{2}-\d{2}$/.test(updates.endDate) ? updates.endDate : '';
    }
    if (updates.startTime !== undefined) {
      payload.startTime =
        updates.startTime && /^\d{2}:\d{2}$/.test(updates.startTime) ? updates.startTime : '';
    }
    if (updates.location !== undefined) payload.location = truncateString(updates.location, 160);
    if (updates.characterName !== undefined) {
      payload.characterName = truncateString(updates.characterName, 100);
    }
    if (updates.seriesName !== undefined) {
      payload.seriesName = truncateString(updates.seriesName, 100);
    }
    if (updates.roleOrPlan !== undefined) {
      payload.roleOrPlan = truncateString(updates.roleOrPlan, 160);
    }
    if (updates.companions !== undefined) {
      payload.companions = truncateString(updates.companions, 160);
    }
    if (updates.dayNote !== undefined) payload.dayNote = truncateString(updates.dayNote, 2000);
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.reminderHoursBefore !== undefined) {
      payload.reminderHoursBefore = Math.min(
        168,
        Math.max(1, Number(updates.reminderHoursBefore) || 24)
      );
    }
    if (updates.packingChecklist !== undefined) {
      payload.packingChecklist = sanitizeChecklist(updates.packingChecklist);
    }

    await updateDoc(doc(db, 'workspaces', workspaceId, 'events', eventId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEvent(workspaceId: string, eventId: string) {
  const path = `workspaces/${workspaceId}/events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateClientInput {
  name: string;
  socialLink?: string;
  phone?: string;
  headSize?: string;
  skinType?: string;
  lensNotes?: string;
  notes?: string;
}

export async function createClient(
  workspaceId: string,
  user: User,
  input: CreateClientInput
): Promise<string> {
  const clientId = generateSafeId('cli');
  const path = `workspaces/${workspaceId}/clients/${clientId}`;
  const cleanName = truncateString(input.name, 80);
  if (!cleanName) {
    throw new Error('Vui lòng nhập tên khách hàng.');
  }
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'clients', clientId), {
      workspaceId,
      name: cleanName,
      socialLink: truncateString(input.socialLink || '', 300),
      phone: truncateString(input.phone || '', 30),
      headSize: truncateString(input.headSize || '', 60),
      skinType: truncateString(input.skinType || '', 100),
      lensNotes: truncateString(input.lensNotes || '', 160),
      notes: truncateString(input.notes || '', 1000),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return clientId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClientFields(
  workspaceId: string,
  clientId: string,
  updates: Partial<
    Omit<StudioClient, 'id' | 'workspaceId' | 'createdBy' | 'createdAt' | 'updatedAt'>
  >
) {
  const path = `workspaces/${workspaceId}/clients/${clientId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.name !== undefined && updates.name.trim()) {
      payload.name = truncateString(updates.name, 80);
    }
    if (updates.socialLink !== undefined) {
      payload.socialLink = truncateString(updates.socialLink, 300);
    }
    if (updates.phone !== undefined) {
      payload.phone = truncateString(updates.phone, 30);
    }
    if (updates.headSize !== undefined) {
      payload.headSize = truncateString(updates.headSize, 60);
    }
    if (updates.skinType !== undefined) {
      payload.skinType = truncateString(updates.skinType, 100);
    }
    if (updates.lensNotes !== undefined) {
      payload.lensNotes = truncateString(updates.lensNotes, 160);
    }
    if (updates.notes !== undefined) {
      payload.notes = truncateString(updates.notes, 1000);
    }
    await updateDoc(doc(db, 'workspaces', workspaceId, 'clients', clientId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClient(workspaceId: string, clientId: string) {
  const path = `workspaces/${workspaceId}/clients/${clientId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'clients', clientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addReferenceImage(
  workspaceId: string,
  user: User,
  input: {
    taskId: string;
    taskTitle: string;
    characterName: string;
    caption: string;
    kind: ReferenceKind;
    imageData: string;
    storageProvider?: 'local_device' | 'url' | 'firestore' | 'google_drive';
    driveFileId?: string;
    driveWebViewLink?: string;
    driveFileName?: string;
  }
): Promise<string> {
  const refId = generateSafeId('ref');
  const path = `workspaces/${workspaceId}/references/${refId}`;
  const trimmedData = input.imageData.trim();
  if (trimmedData.length < 5 || trimmedData.length > 140000) {
    throw new Error('Dữ liệu ảnh không hợp lệ. Hãy chọn ảnh từ thiết bị hoặc dán đường dẫn URL.');
  }

  const resolvedProvider =
    input.storageProvider ||
    (trimmedData.startsWith('localimg://')
      ? 'local_device'
      : trimmedData.startsWith('http://') || trimmedData.startsWith('https://')
      ? 'url'
      : 'firestore');

  try {
    const payload: Record<string, unknown> = {
      workspaceId,
      taskId: truncateString(input.taskId, 128),
      taskTitle: truncateString(input.taskTitle, 140),
      characterName: truncateString(input.characterName, 100),
      caption: truncateString(input.caption, 240),
      kind: input.kind,
      imageData: trimmedData,
      storageProvider: resolvedProvider,
      uploadedBy: user.uid,
      uploadedByName: truncateString(user.displayName || 'Stylist', 80) || 'Stylist',
      createdAt: serverTimestamp(),
    };

    if (input.driveFileId) {
      payload.driveFileId = truncateString(input.driveFileId, 128);
    }
    if (input.driveWebViewLink) {
      payload.driveWebViewLink = truncateString(input.driveWebViewLink, 500);
    }
    if (input.driveFileName) {
      payload.driveFileName = truncateString(input.driveFileName, 200);
    }

    await setDoc(doc(db, 'workspaces', workspaceId, 'references', refId), payload);

    if (input.taskId) {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'tasks', input.taskId), {
        refCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }

    await logTeamActivity(
      workspaceId,
      user,
      input.taskId,
      input.taskTitle || input.characterName || 'Kho ảnh mẫu',
      `Đã lưu ảnh mẫu (${input.kind === 'wip' ? 'WIP' : input.kind === 'final' ? 'Thành phẩm' : 'Mẫu gốc'})`
    );

    return refId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteReferenceImage(
  workspaceId: string,
  refId: string,
  taskId?: string
) {
  const path = `workspaces/${workspaceId}/references/${refId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'references', refId));
    if (taskId) {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'tasks', taskId), {
        refCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function logTeamActivity(
  workspaceId: string,
  user: User,
  taskId: string,
  taskTitle: string,
  action: string
) {
  const actId = generateSafeId('act');
  const path = `workspaces/${workspaceId}/activities/${actId}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'activities', actId), {
      workspaceId,
      taskId: truncateString(taskId, 128),
      taskTitle: truncateString(taskTitle, 140),
      actorUid: user.uid,
      actorName: truncateString(user.displayName || 'Stylist', 80) || 'Stylist',
      action: truncateString(action, 200) || 'Đã cập nhật tiến độ',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-fatal logging should still surface rule errors via structured handler
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Explicit user-triggered starter dataset (4 realistic cosplay/wig/makeup tasks + 3 sample photos)
 * including active wig, makeup appointment, and a completed order pending billing check.
 */
export async function seedStarterCosplayData(workspaceId: string, user: User): Promise<void> {
  const now = Date.now();
  const in14Hours = toLocalDateTimeInput(new Date(now + 14 * 3_600_000));
  const in2Days = toLocalDateTimeInput(new Date(now + 2 * 86_400_000));
  const in5Days = toLocalDateTimeInput(new Date(now + 5 * 86_400_000));
  const yesterday = toLocalDateTimeInput(new Date(now - 20 * 3_600_000));

  const displayName = truncateString(user.displayName || 'Stylist', 80) || 'Stylist';

  const t1 = generateSafeId('task');
  const t2 = generateSafeId('task');
  const t3 = generateSafeId('task');
  const t4 = generateSafeId('task');

  const path = `workspaces/${workspaceId}/tasks`;
  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'workspaces', workspaceId, 'tasks', t1), {
      workspaceId,
      title: 'Combo Wig bạch kim tết bím + Makeup Frieren',
      characterName: 'Frieren',
      seriesName: 'Sousou no Frieren',
      category: 'wig_makeup',
      status: 'in_progress',
      priority: 'urgent',
      deadline: in14Hours,
      reminderHoursBefore: 24,
      clientName: 'Khánh Linh',
      wigSpecs: 'Wig base bạc 70cm, vòng đầu 55cm, kẹp giữ mái bằng keo nhẹ giữ độ rũ tự nhiên',
      makeupSpecs: 'Tone trong trẻo nhẹ nhàng, lens xanh lục 14.0mm, mi tách sợi mảnh, vẽ bọng mắt sáng',
      notes: 'Khách hẹn 7h sáng tại studio. Mái ôm nhẹ gò má để đội tai elf không lộ lưới.',
      estimatedMinutes: 210,
      trackedMinutes: 95,
      price: 750000,
      deposit: 300000,
      paymentStatus: 'deposit',
      paymentNote: 'Đã ck cọc 300k qua Vietcombank',
      paymentConfirmedAt: '',
      checklist: CHECKLIST_TEMPLATES.wig_makeup.map((text, idx) => ({
        id: `s1_${idx}`,
        text,
        done: idx < 3,
      })),
      assigneeUid: user.uid,
      assigneeName: displayName,
      coverImage: STUDIO_ASSETS.refWigSilver,
      refCount: 1,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'tasks', t2), {
      workspaceId,
      title: 'Makeup Cosplay Diluc đi Fes sáng Chủ Nhật',
      characterName: 'Diluc',
      seriesName: 'Genshin Impact',
      category: 'makeup_test',
      status: 'todo',
      priority: 'high',
      deadline: in2Days,
      reminderHoursBefore: 24,
      clientName: 'Minh Quân',
      wigSpecs: '',
      makeupSpecs: 'Tone nam sắc sảo, tạo khối sống mũi cao, kẻ mắt xếch đuôi đậm, khách tự mang lens đỏ, da hơi dầu cần xịt khóa nền kỹ',
      notes: 'Makeup tại nhà khách Quận 3 lúc 6h30 sáng. Mang thêm keo kích mí và phấn phủ kiềm dầu.',
      estimatedMinutes: 90,
      trackedMinutes: 0,
      price: 400000,
      deposit: 150000,
      paymentStatus: 'deposit',
      paymentNote: 'Cọc giữ lịch 150k',
      paymentConfirmedAt: '',
      checklist: CHECKLIST_TEMPLATES.makeup_test.map((text, idx) => ({
        id: `s2_${idx}`,
        text,
        done: idx === 0,
      })),
      assigneeUid: user.uid,
      assigneeName: displayName,
      coverImage: STUDIO_ASSETS.refWigCrimson,
      refCount: 1,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'tasks', t3), {
      workspaceId,
      title: 'Hoàn thiện trâm cài tóc & giáp vai EVA ánh kim',
      characterName: 'Neuvillette',
      seriesName: 'Genshin Impact',
      category: 'prop',
      status: 'review',
      priority: 'medium',
      deadline: in5Days,
      reminderHoursBefore: 48,
      clientName: 'Dự án Team Fes',
      wigSpecs: 'EVA foam 5mm sơn giả đồng cổ + trâm cài gắn lông vũ xanh navy',
      makeupSpecs: '',
      notes: 'Gắn thêm nam châm neodymium mặt sau giáp vai để cố định chắc lên áo choàng.',
      estimatedMinutes: 300,
      trackedMinutes: 260,
      price: 850000,
      deposit: 400000,
      paymentStatus: 'deposit',
      paymentNote: 'Cọc vật liệu 400k',
      paymentConfirmedAt: '',
      checklist: CHECKLIST_TEMPLATES.prop.map((text, idx) => ({
        id: `s3_${idx}`,
        text,
        done: idx < 4,
      })),
      assigneeUid: user.uid,
      assigneeName: displayName,
      coverImage: STUDIO_ASSETS.refPropArmor,
      refCount: 1,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'tasks', t4), {
      workspaceId,
      title: 'Style wig đuôi ngựa đỏ dựng gai cứng',
      characterName: 'Diluc (Red Dead)',
      seriesName: 'Genshin Impact',
      category: 'style_wig',
      status: 'done',
      priority: 'high',
      deadline: yesterday,
      reminderHoursBefore: 24,
      clientName: 'Minh Quân',
      wigSpecs: 'Wig base đỏ đô + ngàm kẹp đuôi dài, đánh rối 3 tầng, sấy cứng Got2b',
      makeupSpecs: '',
      notes: 'Đã giao hộp wig tận tay tối qua, chờ đối soát chuyển khoản phần còn lại.',
      estimatedMinutes: 240,
      trackedMinutes: 225,
      price: 680000,
      deposit: 300000,
      paymentStatus: 'deposit',
      paymentNote: 'Đã cọc 300k, còn 380k chờ khách chuyển khoản',
      paymentConfirmedAt: '',
      checklist: CHECKLIST_TEMPLATES.style_wig.map((text, idx) => ({
        id: `s4_${idx}`,
        text,
        done: true,
      })),
      assigneeUid: user.uid,
      assigneeName: displayName,
      coverImage: STUDIO_ASSETS.refWigCrimson,
      refCount: 0,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'references', generateSafeId('ref')), {
      workspaceId,
      taskId: t1,
      taskTitle: 'Combo Wig bạch kim tết bím + Makeup Frieren',
      characterName: 'Frieren',
      caption: 'Mẫu phom mái tỉa lông vũ và phần tết bím ôm sát thái dương',
      kind: 'reference',
      imageData: STUDIO_ASSETS.refWigSilver,
      uploadedBy: user.uid,
      uploadedByName: displayName,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'references', generateSafeId('ref')), {
      workspaceId,
      taskId: t2,
      taskTitle: 'Makeup Cosplay Diluc đi Fes sáng Chủ Nhật',
      characterName: 'Diluc',
      caption: 'Phom đuôi ngựa cao đỏ thẫm để canh tỷ lệ trang điểm sắc nét',
      kind: 'wip',
      imageData: STUDIO_ASSETS.refWigCrimson,
      uploadedBy: user.uid,
      uploadedByName: displayName,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'references', generateSafeId('ref')), {
      workspaceId,
      taskId: t3,
      taskTitle: 'Hoàn thiện trâm cài tóc & giáp vai EVA ánh kim',
      characterName: 'Neuvillette',
      caption: 'Bảng màu sơn giả đồng cổ và chi tiết lông vũ trên phụ kiện cài tóc',
      kind: 'reference',
      imageData: STUDIO_ASSETS.refPropArmor,
      uploadedBy: user.uid,
      uploadedByName: displayName,
      createdAt: serverTimestamp(),
    });

    const fesDate = toLocalDateInput(new Date(now + 6 * 86_400_000));
    const noteDate = toLocalDateInput(new Date(now + 3 * 86_400_000));

    batch.set(doc(db, 'workspaces', workspaceId, 'events', generateSafeId('evt')), {
      workspaceId,
      eventType: 'fes',
      title: 'Color Fiesta — Ngày đi Fes cá nhân',
      eventDate: fesDate,
      endDate: '',
      startTime: '08:30',
      location: 'SECC Quận 7, TP.HCM',
      characterName: 'Raiden Shogun',
      seriesName: 'Genshin Impact',
      roleOrPlan: 'Đi chơi Fes + dạo gian hàng Artist & chụp ảnh nhóm',
      companions: 'Photo: Minh Anh, Support: Gia Hân',
      dayNote: 'Tập trung cổng B lúc 8h30. Nhớ mang thêm giày bệt để thay lúc di chuyển giữa sảnh.',
      status: 'confirmed',
      reminderHoursBefore: 24,
      packingChecklist: EVENT_PACKING_TEMPLATES.fes.map((text, idx) => ({
        id: `ev1_${idx}`,
        text,
        done: idx < 2,
      })),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'workspaces', workspaceId, 'events', generateSafeId('evt')), {
      workspaceId,
      eventType: 'note_day',
      title: 'Note: Mở bán vé Early Bird & chốt slot shoot ngoại cảnh',
      eventDate: noteDate,
      endDate: '',
      startTime: '12:00',
      location: 'Online / Fanpage sự kiện',
      characterName: '',
      seriesName: '',
      roleOrPlan: 'Canh mua vé sớm và báo lại lịch cho photographer',
      companions: '',
      dayNote: '12h trưa mở link bán vé ưu đãi, nhớ kiểm tra lại ngày trống trước khi nhận thêm đơn wig cuối tuần.',
      status: 'planned',
      reminderHoursBefore: 12,
      packingChecklist: [],
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

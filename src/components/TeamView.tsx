import React, { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  Share2,
  UserMinus,
  Users,
} from 'lucide-react';
import type {
  CosplayTask,
  MemberRole,
  TeamActivity,
  UserMembership,
  Workspace,
  WorkspaceMember,
} from '../types';
import { ROLE_LABELS, STATUS_LABELS } from '../types';
import { getChecklistProgress, getCountdown } from '../lib/utils';

interface TeamViewProps {
  activeWorkspace: Workspace | null;
  memberships: UserMembership[];
  members: WorkspaceMember[];
  tasks: CosplayTask[];
  activities: TeamActivity[];
  currentUserUid: string;
  nowMs: number;
  onSwitchWorkspace: (workspaceId: string) => Promise<void>;
  onCreateTeam: (name: string, description: string) => Promise<void>;
  onJoinTeam: (code: string, specialty: string) => Promise<void>;
  onUpdateRole: (uid: string, role: 'stylist' | 'member', specialty: string) => Promise<void>;
  onUpdateMySpecialty: (specialty: string) => Promise<void>;
  onRemoveMember: (uid: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const TeamView: React.FC<TeamViewProps> = ({
  activeWorkspace,
  memberships,
  members,
  tasks,
  activities,
  currentUserUid,
  nowMs,
  onSwitchWorkspace,
  onCreateTeam,
  onJoinTeam,
  onUpdateRole,
  onUpdateMySpecialty,
  onRemoveMember,
  onToast,
}) => {
  const [teamName, setTeamName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinSpecialty, setJoinSpecialty] = useState('Wig Stylist');
  const [mySpecialtyDraft, setMySpecialtyDraft] = useState('');
  const [editingMySpecialty, setEditingMySpecialty] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isOwner = activeWorkspace?.ownerId === currentUserUid;
  const myMemberRecord = members.find((m) => m.uid === currentUserUid);

  const handleCopyCode = async () => {
    if (!activeWorkspace) return;
    try {
      await navigator.clipboard.writeText(activeWorkspace.inviteCode);
      setCopiedCode(true);
      onToast(`Đã sao chép mã mời ${activeWorkspace.inviteCode}. Gửi cho đồng đội để cùng cập nhật tiến độ!`);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      onToast('Không thể sao chép tự động.');
    }
  };

  const handleShareTeamSummary = async () => {
    if (!activeWorkspace) return;
    const activeTasks = tasks.filter((t) => t.status !== 'done' && t.status !== 'archived');
    const doneTasks = tasks.filter((t) => t.status === 'done');

    const lines = [
      `[Báo cáo tiến độ — ${activeWorkspace.name}]`,
      `Đang xử lý: ${activeTasks.length} đơn · Đã hoàn thành: ${doneTasks.length} đơn`,
      '',
      ...activeTasks.slice(0, 10).map((t, i) => {
        const cd = getCountdown(t.deadline, t.status, nowMs);
        const prog = getChecklistProgress(t.checklist);
        return `${i + 1}. ${t.title} [${STATUS_LABELS[t.status]}] — ${cd.compactLabel}${
          prog.total > 0 ? ` (${prog.percent}%)` : ''
        }${t.assigneeName ? ` · @${t.assigneeName}` : ''}`;
      }),
    ];

    const text = lines.join('\n');
    try {
      if (navigator.share) {
        await navigator.share({ title: `Tiến độ ${activeWorkspace.name}`, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      onToast('Đã sao chép bảng tổng hợp tiến độ nhóm — sẵn sàng dán vào Zalo / Messenger / Discord!');
    } catch {
      onToast('Không thể sao chép tự động.');
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) return;
    setSubmitting(true);
    try {
      await onCreateTeam(teamName.trim(), teamDesc.trim());
      setTeamName('');
      setTeamDesc('');
      onToast('Đã tạo không gian Team mới và sẵn sàng mời thành viên!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể tạo nhóm.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setSubmitting(true);
    try {
      await onJoinTeam(joinCode.trim(), joinSpecialty.trim());
      setJoinCode('');
      onToast('Đã tham gia không gian Team thành công!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không thể tham gia nhóm.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
            Team &amp; Chia sẻ tiến độ
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Cộng tác trực tiếp theo thời gian thực với team cosplay, phân công người phụ trách và gửi nhanh báo cáo tiến độ.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleShareTeamSummary()}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-medium px-4 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Share2 className="w-4 h-4" />
          <span>Gửi báo cáo tiến độ nhóm</span>
        </button>
      </div>

      {/* Workspace Switcher & Active Invite Code */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Không gian làm việc của bạn ({memberships.length})
            </h2>
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {memberships.map((ms) => {
              const active = ms.workspaceId === activeWorkspace?.id;
              return (
                <div
                  key={ms.workspaceId}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {ms.workspaceName}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {ms.isPersonal ? 'Studio cá nhân' : 'Không gian Team'}
                      <span aria-hidden="true"> · </span>
                      {ROLE_LABELS[ms.role]}
                      {!ms.isPersonal && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono">Mã: {ms.inviteCode}</span>
                        </>
                      )}
                    </p>
                  </div>

                  {active ? (
                    <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 whitespace-nowrap shrink-0">
                      Đang mở
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onSwitchWorkspace(ms.workspaceId)}
                      className="min-h-[36px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Chuyển sang
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {activeWorkspace && !activeWorkspace.isPersonal && (
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Mã mời tham gia nhóm <strong>{activeWorkspace.name}</strong>
                </p>
                <p className="font-mono text-xl font-bold tracking-widest text-indigo-700 dark:text-indigo-400 mt-0.5">
                  {activeWorkspace.inviteCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-4 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {copiedCode ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>{copiedCode ? 'Đã sao chép' : 'Sao chép mã mời'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Create Team or Join via Code */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Plus className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              Tạo không gian Team mới
            </h2>
            <input
              type="text"
              required
              maxLength={80}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="VD: Team Fes Hè 2026 / Tiệm Wig Kumo"
              className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100"
            />
            <input
              type="text"
              maxLength={300}
              value={teamDesc}
              onChange={(e) => setTeamDesc(e.target.value)}
              placeholder="Mô tả ngắn (tùy chọn)"
              className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[42px] rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 text-xs font-semibold cursor-pointer"
            >
              Tạo Team &amp; lấy mã mời
            </button>
          </form>

          <form
            onSubmit={(e) => void handleJoinSubmit(e)}
            className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              Tham gia Team bằng mã mời
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                maxLength={12}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Nhập mã 6 ký tự"
                className="min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm font-mono uppercase tracking-wider text-zinc-900 dark:text-zinc-100"
              />
              <input
                type="text"
                maxLength={60}
                value={joinSpecialty}
                onChange={(e) => setJoinSpecialty(e.target.value)}
                placeholder="Chuyên môn (VD: Style Wig)"
                className="min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-900 dark:text-zinc-100 cursor-pointer"
            >
              Vào nhóm ngay
            </button>
          </form>
        </div>
      </div>

      {/* Team Members & Live Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              Thành viên hiện tại ({members.length})
            </h2>
            {myMemberRecord && !editingMySpecialty && (
              <button
                type="button"
                onClick={() => {
                  setMySpecialtyDraft(myMemberRecord.specialty);
                  setEditingMySpecialty(true);
                }}
                className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Đổi chuyên môn của tôi
              </button>
            )}
          </div>

          {editingMySpecialty && (
            <div className="flex items-center gap-2 pb-2">
              <input
                type="text"
                maxLength={60}
                value={mySpecialtyDraft}
                onChange={(e) => setMySpecialtyDraft(e.target.value)}
                placeholder="VD: Style Wig, May trang phục, Make-up..."
                className="flex-1 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs text-zinc-900 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={async () => {
                  await onUpdateMySpecialty(mySpecialtyDraft.trim() || 'Thành viên');
                  setEditingMySpecialty(false);
                  onToast('Đã cập nhật chuyên môn của bạn.');
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-indigo-700 text-white text-xs font-medium cursor-pointer"
              >
                Lưu
              </button>
              <button
                type="button"
                onClick={() => setEditingMySpecialty(false)}
                className="min-h-[40px] px-3 rounded-xl text-xs text-zinc-500 cursor-pointer"
              >
                Hủy
              </button>
            </div>
          )}

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {members.map((member) => {
              const assignedActive = tasks.filter(
                (t) => t.assigneeUid === member.uid && t.status !== 'done' && t.status !== 'archived'
              ).length;
              const assignedDone = tasks.filter(
                (t) => t.assigneeUid === member.uid && t.status === 'done'
              ).length;

              return (
                <div
                  key={member.uid}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {member.photoURL ? (
                      <img
                        src={member.photoURL}
                        alt={member.displayName}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-xs font-bold shrink-0">
                        {member.displayName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {member.displayName}
                        {member.uid === currentUserUid ? ' (Bạn)' : ''}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {ROLE_LABELS[member.role]}
                        {member.specialty ? ` · ${member.specialty}` : ''}
                        {' · '}
                        <span className="font-mono">
                          {assignedActive} đang làm / {assignedDone} xong
                        </span>
                      </p>
                    </div>
                  </div>

                  {isOwner && member.uid !== currentUserUid && (
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={member.role === 'owner' ? 'stylist' : member.role}
                        onChange={(e) =>
                          void onUpdateRole(
                            member.uid,
                            e.target.value as Extract<MemberRole, 'stylist' | 'member'>,
                            member.specialty
                          )
                        }
                        className="min-h-[36px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 text-xs text-zinc-800 dark:text-zinc-200"
                      >
                        <option value="stylist">Stylist chính</option>
                        <option value="member">Thành viên</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void onRemoveMember(member.uid)}
                        title="Xóa khỏi nhóm"
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Real-time Activity Log */}
        <div className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Nhật ký tiến độ trực tiếp
          </h2>
          {activities.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4">
              Mọi thay đổi trạng thái đơn, tải ảnh mẫu hay cập nhật checklist của team sẽ xuất hiện ngay tại đây.
            </p>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-[380px] overflow-y-auto pr-1">
              {activities.map((act) => (
                <div key={act.id} className="py-3 space-y-0.5">
                  <p className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed">
                    <strong className="font-semibold text-zinc-900 dark:text-white">
                      {act.actorName}
                    </strong>{' '}
                    — {act.action}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                    {act.createdAt
                      ? new Intl.DateTimeFormat('vi-VN', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        }).format(act.createdAt.toDate())
                      : 'Vừa xong'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

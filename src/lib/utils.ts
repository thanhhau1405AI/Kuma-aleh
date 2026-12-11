import type { ChecklistItem, CosplayEvent, CosplayTask, PaymentStatus } from '../types';
import {
  CATEGORY_LABELS,
  EVENT_STATUS_LABELS,
  EVENT_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  STATUS_LABELS,
} from '../types';

export interface CountdownInfo {
  totalMs: number;
  isOverdue: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  urgency: 'overdue' | 'critical' | 'soon' | 'normal' | 'done';
  compactLabel: string;
  detailedClock: string;
}

export function getCountdown(deadlineIso: string, status: string, nowMs: number): CountdownInfo {
  const targetMs = new Date(deadlineIso).getTime();
  const safeTarget = Number.isNaN(targetMs) ? nowMs : targetMs;
  const diff = safeTarget - nowMs;
  const isOverdue = diff < 0;
  const abs = Math.abs(diff);

  const days = Math.floor(abs / 86_400_000);
  const hours = Math.floor((abs % 86_400_000) / 3_600_000);
  const minutes = Math.floor((abs % 3_600_000) / 60_000);
  const seconds = Math.floor((abs % 60_000) / 1_000);

  const pad = (n: number) => String(n).padStart(2, '0');
  const detailedClock =
    days > 0
      ? `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
      : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;

  let urgency: CountdownInfo['urgency'] = 'normal';
  if (status === 'done' || status === 'archived') {
    urgency = 'done';
  } else if (isOverdue) {
    urgency = 'overdue';
  } else if (diff <= 24 * 3_600_000) {
    urgency = 'critical';
  } else if (diff <= 72 * 3_600_000) {
    urgency = 'soon';
  }

  let compactLabel = '';
  if (status === 'done') {
    compactLabel = 'Đã hoàn thành';
  } else if (isOverdue) {
    compactLabel = days > 0 ? `Trễ ${days} ngày ${hours}g` : `Trễ ${hours}g ${minutes}p`;
  } else if (days > 0) {
    compactLabel = `Còn ${days} ngày ${hours}g`;
  } else if (hours > 0) {
    compactLabel = `Còn ${hours}g ${minutes}p`;
  } else {
    compactLabel = `Còn ${minutes}p ${seconds}s`;
  }

  return {
    totalMs: diff,
    isOverdue,
    days,
    hours,
    minutes,
    seconds,
    urgency,
    compactLabel,
    detailedClock,
  };
}

export function formatDateTimeVN(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatShortDateVN(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatCurrencyVN(amount: number): string {
  if (!amount || amount <= 0) return '0 đ';
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}p`;
  if (m === 0) return `${h}g`;
  return `${h}g ${m}p`;
}

export function getChecklistProgress(checklist: ChecklistItem[]): {
  done: number;
  total: number;
  percent: number;
} {
  const total = checklist.length;
  if (total === 0) return { done: 0, total: 0, percent: 0 };
  const done = checklist.filter((item) => item.done).length;
  return { done, total, percent: Math.round((done / total) * 100) };
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export function generateSafeId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${random}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toLocalDateInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatDateOnlyVN(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function formatWeekdayDateVN(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(dt);
}

export function getEventDaysMeta(
  eventDate: string,
  nowMs: number
): { diffDays: number; label: string; isPast: boolean; isToday: boolean; isSoon: boolean } {
  const [y, m, d] = eventDate.split('-').map(Number);
  const today = new Date(nowMs);
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const targetMidnight = new Date(y, (m || 1) - 1, d || 1).getTime();
  const diffDays = Math.round((targetMidnight - todayMidnight) / 86_400_000);

  if (diffDays === 0) {
    return { diffDays, label: 'Hôm nay', isPast: false, isToday: true, isSoon: true };
  }
  if (diffDays === 1) {
    return { diffDays, label: 'Ngày mai', isPast: false, isToday: false, isSoon: true };
  }
  if (diffDays > 1) {
    return {
      diffDays,
      label: `Còn ${diffDays} ngày`,
      isPast: false,
      isToday: false,
      isSoon: diffDays <= 7,
    };
  }
  return {
    diffDays,
    label: `Đã qua ${Math.abs(diffDays)} ngày`,
    isPast: true,
    isToday: false,
    isSoon: false,
  };
}

export function truncateString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeChecklist(items: ChecklistItem[]): ChecklistItem[] {
  return items
    .filter((item) => item.text.trim().length > 0)
    .slice(0, 20)
    .map((item, idx) => ({
      id: (item.id || `chk_${idx}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `chk_${idx}`,
      text: item.text.trim().slice(0, 160),
      done: Boolean(item.done),
    }));
}

/**
 * Compresses an uploaded image file (desktop or iPhone camera roll) into a crisp
 * JPEG data URL guaranteed to stay comfortably under Firestore's 140KB blueprint cap.
 */
export async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
        const maxDim = 920;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 132_000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > 135_000) {
          const smallCanvas = document.createElement('canvas');
          smallCanvas.width = Math.round(width * 0.65);
          smallCanvas.height = Math.round(height * 0.65);
          const sCtx = smallCanvas.getContext('2d');
          if (sCtx) {
            sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
            dataUrl = smallCanvas.toDataURL('image/jpeg', 0.65);
          }
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Generates an Apple Calendar / Google Calendar (.ics) file for a task deadline
 * so iPhone users can receive native iOS Calendar alarms even when the app is closed.
 */
export function downloadTaskICS(task: CosplayTask): void {
  const start = new Date(task.deadline);
  if (Number.isNaN(start.getTime())) return;
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');

  const summary = `[Kumo Atelier] ${task.title}`;
  const description = [
    task.characterName ? `Nhân vật: ${task.characterName} (${task.seriesName || ''})` : '',
    task.clientName ? `Khách hàng: ${task.clientName}` : '',
    task.wigSpecs ? `Thông số: ${task.wigSpecs}` : '',
    task.notes ? `Ghi chú: ${task.notes}` : '',
  ]
    .filter(Boolean)
    .join('\\n');

  const alarmMinutes = Math.max(15, (task.reminderHoursBefore || 24) * 60);

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kumo Atelier//Cosplay & Wig Planner//VI',
    'BEGIN:VEVENT',
    `UID:${task.id}@kumoatelier.app`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${summary.replace(/\n/g, ' ')}`,
    `DESCRIPTION:${description.replace(/\n/g, '\\n')}`,
    'BEGIN:VALARM',
    `TRIGGER:-PT${alarmMinutes}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:Sắp đến hạn: ${task.title}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `deadline-${task.characterName || task.id}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function resolvePaymentStatus(task: Pick<CosplayTask, 'price' | 'deposit' | 'paymentStatus'>): PaymentStatus {
  if (task.paymentStatus) return task.paymentStatus;
  if (!task.price || task.price <= 0) return 'unbilled';
  if (task.deposit >= task.price) return 'paid';
  if (task.deposit > 0) return 'deposit';
  return 'unpaid';
}

export function getRemainingBalance(task: Pick<CosplayTask, 'price' | 'deposit' | 'paymentStatus'>): number {
  const st = resolvePaymentStatus(task);
  if (st === 'paid' || st === 'free') return 0;
  return Math.max(0, (task.price || 0) - (task.deposit || 0));
}

export function buildBillingSummaryText(task: CosplayTask): string {
  const st = resolvePaymentStatus(task);
  const remaining = getRemainingBalance(task);
  const lines = [
    `[Kumo Atelier — Xác nhận hoàn thành & Chi phí]`,
    `• Dịch vụ: ${task.title} (${CATEGORY_LABELS[task.category]})`,
    task.characterName
      ? `• Nhân vật: ${task.characterName}${task.seriesName ? ` (${task.seriesName})` : ''}`
      : null,
    task.clientName ? `• Khách hàng: ${task.clientName}` : null,
    `• Tổng chi phí: ${formatCurrencyVN(task.price)}`,
    `• Đã thanh toán / Cọc: ${formatCurrencyVN(st === 'paid' ? task.price : task.deposit)}`,
    remaining > 0
      ? `• Còn lại cần thanh toán: ${formatCurrencyVN(remaining)}`
      : `• Trạng thái: ${PAYMENT_STATUS_LABELS[st]}`,
    task.paymentNote ? `• Ghi chú thanh toán: ${task.paymentNote}` : null,
  ].filter(Boolean);
  return lines.join('\n');
}

/**
 * Formats a clean progress update message for Zalo / Messenger / Discord sharing
 * or native iOS Web Share sheet.
 */
export function buildProgressShareText(task: CosplayTask, nowMs: number): string {
  const cd = getCountdown(task.deadline, task.status, nowMs);
  const prog = getChecklistProgress(task.checklist);
  const lines = [
    `[Kumo Atelier — Cập nhật tiến độ]`,
    `• Công việc: ${task.title}`,
    task.characterName
      ? `• Nhân vật: ${task.characterName}${task.seriesName ? ` (${task.seriesName})` : ''}`
      : null,
    `• Hạng mục: ${CATEGORY_LABELS[task.category]} · Trạng thái: ${STATUS_LABELS[task.status]}`,
    `• Hạn giao: ${formatDateTimeVN(task.deadline)} (${cd.compactLabel})`,
    prog.total > 0 ? `• Tiến độ checklist: ${prog.done}/${prog.total} bước (${prog.percent}%)` : null,
    task.assigneeName ? `• Phụ trách: ${task.assigneeName}` : null,
    task.wigSpecs ? `• Thông số Wig: ${task.wigSpecs}` : null,
    task.makeupSpecs ? `• Thông số Makeup: ${task.makeupSpecs}` : null,
  ].filter(Boolean);
  return lines.join('\n');
}

export function downloadEventICS(event: CosplayEvent): void {
  const [y, m, d] = event.eventDate.split('-').map(Number);
  if (!y || !m || !d) return;

  const hasTime = /^\d{2}:\d{2}$/.test(event.startTime);
  const fmtDateTime = (dt: Date) =>
    dt
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');

  let dtStartLine = '';
  let dtEndLine = '';
  if (hasTime) {
    const [hh, mm] = event.startTime.split(':').map(Number);
    const start = new Date(y, m - 1, d, hh, mm, 0);
    const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
    dtStartLine = `DTSTART:${fmtDateTime(start)}`;
    dtEndLine = `DTEND:${fmtDateTime(end)}`;
  } else {
    const startStr = event.eventDate.replace(/-/g, '');
    const endBase = event.endDate && /^\d{4}-\d{2}-\d{2}$/.test(event.endDate)
      ? event.endDate
      : event.eventDate;
    const [ey, em, ed] = endBase.split('-').map(Number);
    const nextDay = new Date(ey, em - 1, ed + 1);
    const endStr = toLocalDateInput(nextDay).replace(/-/g, '');
    dtStartLine = `DTSTART;VALUE=DATE:${startStr}`;
    dtEndLine = `DTEND;VALUE=DATE:${endStr}`;
  }

  const summary = `[${EVENT_TYPE_LABELS[event.eventType]}] ${event.title}`;
  const description = [
    event.characterName
      ? `Nhân vật cos: ${event.characterName}${event.seriesName ? ` (${event.seriesName})` : ''}`
      : '',
    event.roleOrPlan ? `Kế hoạch: ${event.roleOrPlan}` : '',
    event.companions ? `Đi cùng / Photo: ${event.companions}` : '',
    event.dayNote ? `Note ngày sự kiện: ${event.dayNote}` : '',
  ]
    .filter(Boolean)
    .join('\\n');

  const alarmMinutes = Math.max(30, (event.reminderHoursBefore || 24) * 60);

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kumo Atelier//Cosplay Event Calendar//VI',
    'BEGIN:VEVENT',
    `UID:${event.id}@kumoatelier.app`,
    `DTSTAMP:${fmtDateTime(new Date())}`,
    dtStartLine,
    dtEndLine,
    `SUMMARY:${summary.replace(/\n/g, ' ')}`,
    event.location ? `LOCATION:${event.location.replace(/\n/g, ' ')}` : null,
    `DESCRIPTION:${description.replace(/\n/g, '\\n')}`,
    'BEGIN:VALARM',
    `TRIGGER:-PT${alarmMinutes}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:Nhắc lịch sự kiện: ${event.title}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `su-kien-${event.eventDate}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildEventShareText(event: CosplayEvent): string {
  const lines = [
    `[Kumo Atelier — ${EVENT_TYPE_LABELS[event.eventType]}]`,
    `• Sự kiện: ${event.title}`,
    `• Ngày: ${formatDateOnlyVN(event.eventDate)}${event.endDate ? ` → ${formatDateOnlyVN(event.endDate)}` : ''}${event.startTime ? ` lúc ${event.startTime}` : ''}`,
    event.location ? `• Địa điểm: ${event.location}` : null,
    event.characterName
      ? `• Nhân vật cos: ${event.characterName}${event.seriesName ? ` (${event.seriesName})` : ''}`
      : null,
    event.roleOrPlan ? `• Kế hoạch: ${event.roleOrPlan}` : null,
    event.companions ? `• Đi cùng / Photo: ${event.companions}` : null,
    `• Trạng thái: ${EVENT_STATUS_LABELS[event.status]}`,
    event.dayNote ? `• Ghi chú ngày: ${event.dayNote}` : null,
  ].filter(Boolean);
  return lines.join('\n');
}

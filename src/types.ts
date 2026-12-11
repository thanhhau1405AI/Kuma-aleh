import type { Timestamp } from 'firebase/firestore';

export type TaskCategory =
  | 'style_wig'
  | 'makeup_test'
  | 'wig_makeup'
  | 'costume'
  | 'prop'
  | 'photoshoot'
  | 'other';

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done' | 'archived';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type PaymentStatus = 'unbilled' | 'unpaid' | 'deposit' | 'paid' | 'free';

export type ReferenceKind = 'reference' | 'wip' | 'final';

export type MemberRole = 'owner' | 'stylist' | 'member';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  activeWorkspaceId: string;
  notifyBeforeHours: number;
  enableBrowserAlerts: boolean;
  theme: 'light' | 'dark';
  bankId?: string;
  bankAccount?: string;
  bankOwner?: string;
  studioDisplayName?: string;
  confirmTemplateNote?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StudioClient {
  id: string;
  workspaceId: string;
  name: string;
  socialLink: string;
  phone: string;
  headSize: string;
  skinType: string;
  lensNotes: string;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserMembership {
  workspaceId: string;
  workspaceName: string;
  inviteCode: string;
  role: MemberRole;
  isPersonal: boolean;
  joinedAt?: Timestamp | null;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  inviteCode: string;
  isPersonal: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface WorkspaceMember {
  uid: string;
  displayName: string;
  photoURL: string;
  role: MemberRole;
  specialty: string;
  inviteCode: string;
  joinedAt?: Timestamp | null;
}

export interface CosplayTask {
  id: string;
  workspaceId: string;
  title: string;
  characterName: string;
  seriesName: string;
  category: TaskCategory;
  status: TaskStatus;
  priority: TaskPriority;
  deadline: string; // ISO string YYYY-MM-DDTHH:mm
  reminderHoursBefore: number;
  clientName: string;
  wigSpecs: string;
  makeupSpecs?: string;
  notes: string;
  estimatedMinutes: number;
  trackedMinutes: number;
  price: number;
  deposit: number;
  paymentStatus?: PaymentStatus;
  paymentNote?: string;
  paymentConfirmedAt?: string;
  checklist: ChecklistItem[];
  assigneeUid: string;
  assigneeName: string;
  coverImage: string;
  refCount: number;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ReferenceStorageProvider = 'local_device' | 'url' | 'firestore' | 'google_drive';

export interface ReferenceImage {
  id: string;
  workspaceId: string;
  taskId: string;
  taskTitle: string;
  characterName: string;
  caption: string;
  kind: ReferenceKind;
  imageData: string;
  storageProvider?: ReferenceStorageProvider;
  driveFileId?: string;
  driveWebViewLink?: string;
  driveFileName?: string;
  uploadedBy: string;
  uploadedByName: string;
  createdAt?: Timestamp | null;
}

export interface TeamActivity {
  id: string;
  workspaceId: string;
  taskId: string;
  taskTitle: string;
  actorUid: string;
  actorName: string;
  action: string;
  createdAt?: Timestamp | null;
}

export type EventType = 'fes' | 'shoot' | 'meetup' | 'note_day';

export type EventStatus = 'planned' | 'confirmed' | 'done' | 'cancelled';

export interface CosplayEvent {
  id: string;
  workspaceId: string;
  eventType: EventType;
  title: string;
  eventDate: string; // YYYY-MM-DD
  endDate: string; // optional YYYY-MM-DD or ''
  startTime: string; // optional HH:mm or ''
  location: string;
  characterName: string;
  seriesName: string;
  roleOrPlan: string;
  companions: string;
  dayNote: string;
  status: EventStatus;
  reminderHoursBefore: number;
  packingChecklist: ChecklistItem[];
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ActiveTab =
  | 'overview'
  | 'tasks'
  | 'events'
  | 'create'
  | 'completed'
  | 'clients'
  | 'deadlines'
  | 'gallery'
  | 'team'
  | 'reminders';

export const VIETQR_BANKS: { code: string; name: string }[] = [
  { code: 'VCB', name: 'Vietcombank (VCB)' },
  { code: 'TCB', name: 'Techcombank (TCB)' },
  { code: 'MB', name: 'MB Bank (MB)' },
  { code: 'ACB', name: 'ACB' },
  { code: 'BIDV', name: 'BIDV' },
  { code: 'ICB', name: 'VietinBank (ICB)' },
  { code: 'VPB', name: 'VPBank (VPB)' },
  { code: 'TPB', name: 'TPBank (TPB)' },
  { code: 'VBA', name: 'Agribank (VBA)' },
  { code: 'STB', name: 'Sacombank (STB)' },
  { code: 'VIB', name: 'VIB' },
  { code: 'OCB', name: 'OCB' },
  { code: 'HDB', name: 'HDBank' },
  { code: 'SHB', name: 'SHB' },
  { code: 'TIMO', name: 'Timo / BVBank' },
  { code: 'CAKE', name: 'CAKE by VPBank' },
  { code: 'MOMO', name: 'Ví MoMo (chỉ hiện số ĐT)' },
];

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  fes: 'Đi Fes / Lễ hội',
  shoot: 'Shoot cá nhân',
  meetup: 'Off / Meetup',
  note_day: 'Note ngày sự kiện',
};

export const EVENT_TYPE_DESCRIPTIONS: Record<EventType, string> = {
  fes: 'Lịch đi Fes, nhân vật cos hôm đó, vé vào cổng & đồ mang theo',
  shoot: 'Buổi chụp hình cá nhân, concept, studio & photographer',
  meetup: 'Hẹn cafe, test đồ, tụ họp team hoặc đi support bạn bè',
  note_day: 'Ghi chú ngày mở bán vé, ngày Fes diễn ra hoặc lưu ý quan trọng',
};

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  planned: 'Dự định đi',
  confirmed: 'Đã chốt lịch',
  done: 'Đã tham gia',
  cancelled: 'Đã hủy',
};

export const EVENT_PACKING_TEMPLATES: Record<EventType, string[]> = {
  fes: [
    'Vé Fes / QR check-in & CCCD',
    'Wig đã style + lưới trùm tóc + kẹp tăm',
    'Trang phục full set + giày + phụ kiện',
    'Lens + nước ngâm + nhỏ mắt + đồ makeup dặm lại',
    'Kim băng, keo dán vải, sạc dự phòng & nước uống',
  ],
  shoot: [
    'Wig + lược chải + keo xịt giữ nếp mini',
    'Trang phục đã ủi phẳng + giày chụp hình',
    'Phụ kiện / Prop theo concept & moodboard pose',
    'Lens, mi giả dự phòng & son/phấn phủ dặm nền',
    'Khăn giấy, kim băng & sạc dự phòng',
  ],
  meetup: [
    'Đồ test / phụ kiện cần mang theo',
    'Sạc dự phòng & kiểm tra địa điểm hẹn',
  ],
  note_day: [],
};

export const CATEGORY_LABELS: Record<TaskCategory, string> = {
  style_wig: 'Style Wig',
  makeup_test: 'Makeup Cosplay',
  wig_makeup: 'Combo Wig + Makeup',
  costume: 'Trang phục',
  prop: 'Phụ kiện / Prop',
  photoshoot: 'Lịch Shoot / Fes (Cũ)',
  other: 'Khác',
};

export const CATEGORY_DESCRIPTIONS: Record<TaskCategory, string> = {
  style_wig: 'Cắt tỉa mái, đánh rối, dựng gai, uốn nhiệt & giữ form',
  makeup_test: 'Đơn nhận makeup khách, tone mắt môi, lens & lịch hẹn',
  wig_makeup: 'Trọn gói style wig kết hợp makeup đồng bộ nhân vật',
  costume: 'May đo, giặt ủi hơi nước & chỉnh sửa form đồ khách',
  prop: 'Gia công phụ kiện, vũ khí, giáp EVA & trâm cài',
  photoshoot: 'Hạng mục cũ (hiện đã tách riêng sang Lịch Fes & Shoot)',
  other: 'Các đầu việc dịch vụ cosplay khác',
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'Chờ nhận',
  in_progress: 'Đang làm',
  review: 'Chờ duyệt',
  done: 'Hoàn thành',
  archived: 'Đã lưu trữ',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unbilled: 'Chưa tính phí',
  unpaid: 'Chưa thanh toán',
  deposit: 'Đã cọc (còn thiếu)',
  paid: 'Đã thu đủ',
  free: 'Nội bộ / Miễn phí',
};

export const REFERENCE_KIND_LABELS: Record<ReferenceKind, string> = {
  reference: 'Ảnh mẫu gốc',
  wip: 'Tiến độ WIP',
  final: 'Thành phẩm',
};

export const ROLE_LABELS: Record<MemberRole, string> = {
  owner: 'Trưởng nhóm',
  stylist: 'Stylist chính',
  member: 'Thành viên',
};

export const CHECKLIST_TEMPLATES: Record<TaskCategory, string[]> = {
  style_wig: [
    'Kiểm tra wig base, màu tóc & lưới lót',
    'Gội xả mềm / là thẳng sợi tơ bị gãy',
    'Cắt mái & tỉa layer theo mặt nhân vật',
    'Đánh rối gốc, tạo phom / dựng gai hoặc tết bím',
    'Xịt keo Got2b & sấy cố định form',
    'Chụp ảnh 4 góc gửi khách duyệt',
    'Đóng gói hộp chống móp & bàn giao',
  ],
  makeup_test: [
    'Kiểm tra tình trạng da, dưỡng ẩm & kem lót kiềm dầu',
    'Đeo lens đúng mẫu & kiểm tra độ êm mắt',
    'Đánh nền, tạo khối sống mũi & vẽ chân mày nhân vật',
    'Kẻ eyeliner, dán kích mí, gắn mi giả & vẽ bọng mắt',
    'Phối màu môi, má hồng & nhấn bắt sáng theo ánh đèn',
    'Đội wig test tổng thể dưới ánh sáng tự nhiên & flash',
    'Xịt khóa nền chống trôi & chụp ảnh chốt layout',
  ],
  wig_makeup: [
    'Kiểm tra wig base, cắt tỉa mái & tạo phom hoàn chỉnh',
    'Xịt keo cố định wig & chụp ảnh duyệt trước ngày hẹn',
    'Chuẩn bị bảng màu makeup, lens, mi giả & keo dán',
    'Thực hiện makeup nhân vật (nền, khối, mắt, mi, môi)',
    'Đội wig hoàn thiện, canh tỷ lệ mái với chân mày',
    'Xịt khóa nền & kiểm tra tổng thể trước khi xuất phát',
  ],
  costume: [
    'Kiểm tra số đo & danh sách phụ kiện đi kèm',
    'Giặt / ủi hơi nước toàn bộ trang phục',
    'Chỉnh sửa đường may, gắn khuy hoặc độn vai',
    'Mặc thử test cử động & kiểm tra form',
    'Xếp túi chống nhăn chuẩn bị đi fes/shoot',
  ],
  prop: [
    'In rập / cắt phom EVA foam theo tỷ lệ',
    'Dán ghép, chà nhám & phủ keo lót (Plasti Dip)',
    'Sơn lót, lên màu chi tiết & hiệu ứng bóng/cũ',
    'Gắn khớp tháo lắp để dễ vận chuyển',
    'Phủ lớp bảo vệ chống trầy & kiểm tra độ bền',
  ],
  photoshoot: [
    'Chốt concept, moodboard & danh sách góc pose',
    'Xác nhận lịch với Photographer & Support',
    'Kiểm tra lại wig, đồ, giày, lens & kim băng dự phòng',
    'Sạc đầy pin phụ kiện LED / chuẩn bị đồ ăn nhẹ',
  ],
  other: [
    'Xác nhận yêu cầu chi tiết',
    'Chuẩn bị vật liệu cần thiết',
    'Thực hiện & kiểm tra chất lượng',
  ],
};

export const WIG_SPEC_PRESETS = [
  'Vòng đầu 55cm',
  'Vòng đầu 57cm',
  'Đánh rối phồng đỉnh',
  'Xịt keo cứng Got2b',
  'Tỉa mái ôm gò má',
  'Uốn nhiệt sóng nhẹ',
  'Đóng hộp chống móp',
];

export const MAKEUP_SPEC_PRESETS = [
  'Tone lạnh sắc sảo',
  'Tone ngọt trong trẻo',
  'Kẻ mắt xếch nam tính',
  'Có dán kích mí + mi tách sợi',
  'Khách tự mang lens',
  'Da dầu (cần lót kiềm dầu)',
  'Makeup tận nơi / Fes',
];

export const STUDIO_ASSETS = {
  heroWorkbench: '/src/assets/images/studio_hero_wig_1796882267965.jpg',
  refWigSilver: '/src/assets/images/ref_wig_silver_1796882268203.jpg',
  refWigCrimson: '/src/assets/images/ref_wig_crimson_1796882268164.jpg',
  refPropArmor: '/src/assets/images/ref_prop_armor_1796882268935.jpg',
  appIcon: '/src/assets/images/pwa_app_icon_1796882269867.jpg',
};

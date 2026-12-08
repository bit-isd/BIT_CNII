export type AgendaKind = 'SESSION' | 'CEREMONY' | 'BREAK' | 'KEYNOTE' | 'NETWORKING';

export interface AgendaItem {
  id: string;
  startTime: string;
  endTime: string;
  title: string;
  responsible: string;
  description: string | null;
  kind: AgendaKind;
  sortOrder?: number;
}

export interface EventContent {
  about: { heading: string; body: string };
  background: {
    heading: string;
    intro: string;
    presidentialDirective: { title: string; body: string };
    policyAlignment: { title: string; body: string; pillars: { name: string; description: string }[] };
    coreMandate: { title: string; intro: string; points: string[] };
  };
  objectives: { icon: string; title: string; description: string }[];
  stakeholders: { icon: string; title: string }[];
}

export type RegistrationState = 'OPEN' | 'NOT_YET_OPEN' | 'CLOSED' | 'DISABLED';

export interface PublicEvent {
  slug: string;
  title: string;
  shortTitle: string;
  theme: string;
  description: string;
  organisers: string;
  hostStatement: string;
  participationNote: string;
  venue: { name: string; address: string; directions: string | null; mapUrl: string | null };
  timezone: string;
  arrivalAt: string;
  startsAt: string;
  endsAt: string;
  countdown: { enabled: boolean; target: string };
  contact: { name: string | null; email: string | null; phone: string | null };
  content: EventContent;
  agenda: AgendaItem[];
  registration: { state: RegistrationState; isOpen: boolean; message: string | null; opensAt: string | null; closesAt: string | null; privacyNotice: string };
}

export interface Option {
  id: string;
  label: string;
  requiresDetail?: boolean;
  group?: string;
}

export interface FormOptions {
  titles: Option[];
  sectors: Option[];
  lgas: Option[];
  organisations: Option[];
  designations: string[];
}

export type MaterialCategory = 'BROCHURE' | 'PROGRAMME' | 'PRESENTATION' | 'TECHNICAL_PAPER' | 'REPORT' | 'GUIDELINE' | 'OTHER';

export interface PublicMaterial {
  id: string;
  title: string;
  description: string | null;
  category: MaterialCategory;
  extension: string;
  sizeBytes: number;
  publishedAt?: string | null;
}

export interface AdminMaterial extends PublicMaterial {
  originalFilename: string;
  mimeType: string;
  isPublished: boolean;
  showOnConfirmation: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  uploadedBy: { id: string; fullName: string } | null;
}

export interface Confirmation {
  registrationNumber: string;
  token: string;
  title: string | null;
  fullName: string;
  status: RegistrationStatus;
  registeredAt: string;
  confirmationMessage: string | null;
  event: {
    title: string;
    shortTitle: string;
    theme: string;
    hostStatement: string;
    venueName: string;
    venueAddress: string;
    venueMapUrl: string | null;
    arrivalAt: string;
    startsAt: string;
    endsAt: string;
    timezone: string;
    contactName: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
  };
  materials: PublicMaterial[];
}

export type RegistrationStatus = 'REGISTERED' | 'CANCELLED' | 'DUPLICATE';

export interface Verification {
  valid: boolean;
  status: RegistrationStatus | 'NOT_FOUND';
  registrationNumber?: string;
  name?: string;
  event?: string;
  eventDate?: string;
  checkedIn?: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  roles: string[];
  isSuperAdmin: boolean;
  mustChangePassword: boolean;
  permissions: string[];
  csrfToken: string;
  phone?: string | null;
  lastLoginAt?: string | null;
}

export interface Participant {
  id: string;
  registrationNumber: string;
  title: string | null;
  titleId: string | null;
  titleOther: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
  fullName: string;
  designation: string;
  email: string | null;
  phone: string | null;
  contactMasked: boolean;
  sector: { id: string; label: string } | null;
  sectorId: string;
  sectorOther: string | null;
  organisationName: string;
  organisationId: string | null;
  lga: { id: string; label: string } | null;
  lgaId: string;
  status: RegistrationStatus;
  source: 'PUBLIC' | 'ADMIN';
  duplicateOfId: string | null;
  checkedIn: boolean;
  checkedInAt: string | null;
  checkedInBy: { id: string; fullName: string } | null;
  adminNotes: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  createdBy: { id: string; fullName: string } | null;
  updatedBy: { id: string; fullName: string } | null;
}

export interface ParticipantDetail extends Participant {
  badgeUrl: string | null;
  checkInHistory: { id: string; action: string; method: string; note: string | null; createdAt: string; performedBy: { fullName: string } | null }[];
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CheckInSummary {
  id: string;
  registrationNumber: string;
  fullName: string;
  designation: string;
  organisationName: string;
  sector: string;
  lga: string;
  status: RegistrationStatus;
  checkedIn: boolean;
  checkedInAt: string | null;
  checkedInBy: string | null;
  archived: boolean;
}

export interface LookupCategory {
  id: string;
  code: string;
  name: string;
  description: string | null;
  kind: 'TITLE' | 'SECTOR' | 'LGA' | 'ORGANISATION' | 'DESIGNATION' | 'OTHER';
  isSystem: boolean;
  optionCount: number;
  activeCount: number;
}

export interface LookupOption {
  id: string;
  categoryId: string;
  label: string;
  code: string | null;
  description: string | null;
  isActive: boolean;
  requiresDetail: boolean;
  sortOrder: number;
  usageCount: number;
}

export interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  locked: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  roles: { id: string; name: string; isSuperAdmin: boolean }[];
}

export interface Role {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isSuperAdmin: boolean;
  userCount: number;
  permissionKeys: string[];
}

export interface Permission {
  id: string;
  key: string;
  module: string;
  description: string;
}

export interface AuditEntry {
  id: string;
  userId: string | null;
  userName: string | null;
  actorEmail: string | null;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  success: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

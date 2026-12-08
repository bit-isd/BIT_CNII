import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Skeleton } from '@/components/ui/primitives';
import { P } from '@/features/auth/auth';
import { PublicLayout } from '@/layouts/PublicLayout';
import { AdminLayout, RequirePermission } from '@/layouts/AdminLayout';
import { HomePage } from '@/pages/public/HomePage';
import { RegisterPage } from '@/pages/public/RegisterPage';
import { ConfirmationPage } from '@/pages/public/ConfirmationPage';
import { FindRegistrationPage, NotFoundPage, PrivacyPage, VerifyPage } from '@/pages/public/MiscPages';
import { ChangePasswordPage, ForgotPasswordPage, LoginPage, ProfilePage, ResetPasswordPage } from '@/pages/admin/AuthPages';

// Admin screens are split into their own chunks so public visitors never download them.
const named = <K extends string>(loader: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => loader().then((m) => ({ default: m[name] })));
const DashboardPage = named(() => import('@/pages/admin/DashboardPage'), 'DashboardPage');
const AnalyticsPage = named(() => import('@/pages/admin/DashboardPage'), 'AnalyticsPage');
const ParticipantsPage = named(() => import('@/pages/admin/ParticipantsPage'), 'ParticipantsPage');
const ParticipantDetailPage = named(() => import('@/pages/admin/ParticipantDetailPage'), 'ParticipantDetailPage');
const ParticipantFormPage = named(() => import('@/pages/admin/ParticipantDetailPage'), 'ParticipantFormPage');
const CheckInPage = named(() => import('@/pages/admin/CheckInPage'), 'CheckInPage');
const ReportsPage = named(() => import('@/pages/admin/ReportsPage'), 'ReportsPage');
const EventSettingsPage = named(() => import('@/pages/admin/EventSettingsPage'), 'EventSettingsPage');
const AgendaPage = named(() => import('@/pages/admin/ContentPages'), 'AgendaPage');
const MaterialsPage = named(() => import('@/pages/admin/ContentPages'), 'MaterialsPage');
const CategoriesPage = named(() => import('@/pages/admin/CategoriesPage'), 'CategoriesPage');
const UsersPage = named(() => import('@/pages/admin/AdministrationPages'), 'UsersPage');
const RolesPage = named(() => import('@/pages/admin/AdministrationPages'), 'RolesPage');
const AuditLogPage = named(() => import('@/pages/admin/AdministrationPages'), 'AuditLogPage');
const SystemSettingsPage = named(() => import('@/pages/admin/AdministrationPages'), 'SystemSettingsPage');

const gate = (any: string[], el: ReactNode) => (
  <RequirePermission any={any}>
    <Suspense fallback={<Skeleton className="h-64" />}>{el}</Suspense>
  </RequirePermission>
);

export function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="registration/confirmation/:token" element={<ConfirmationPage />} />
        <Route path="registration/find" element={<FindRegistrationPage />} />
        <Route path="verify/:token" element={<VerifyPage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route path="admin/login" element={<LoginPage />} />
      <Route path="admin/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="admin/reset-password" element={<ResetPasswordPage />} />
      <Route path="admin/change-password" element={<ChangePasswordPage />} />

      <Route path="admin" element={<AdminLayout />}>
        <Route index element={gate([P.DASHBOARD_VIEW], <DashboardPage />)} />
        <Route path="participants" element={gate([P.PARTICIPANTS_READ], <ParticipantsPage />)} />
        <Route path="participants/new" element={gate([P.PARTICIPANTS_CREATE], <ParticipantFormPage />)} />
        <Route path="participants/:id" element={gate([P.PARTICIPANTS_READ], <ParticipantDetailPage />)} />
        <Route path="check-in" element={gate([P.CHECKIN_PERFORM], <CheckInPage />)} />
        <Route path="reports" element={gate([P.EXPORTS_RUN], <ReportsPage />)} />
        <Route path="analytics" element={gate([P.ANALYTICS_VIEW], <AnalyticsPage />)} />
        <Route path="event" element={gate([P.EVENT_MANAGE, P.CONTENT_MANAGE], <EventSettingsPage />)} />
        <Route path="agenda" element={gate([P.AGENDA_MANAGE], <AgendaPage />)} />
        <Route path="materials" element={gate([P.MATERIALS_MANAGE], <MaterialsPage />)} />
        <Route path="categories" element={gate([P.CATEGORIES_MANAGE], <CategoriesPage />)} />
        <Route path="users" element={gate([P.USERS_READ], <UsersPage />)} />
        <Route path="roles" element={gate([P.ROLES_MANAGE], <RolesPage />)} />
        <Route path="audit" element={gate([P.AUDIT_READ], <AuditLogPage />)} />
        <Route path="system" element={gate([P.SYSTEM_SETTINGS], <SystemSettingsPage />)} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
}

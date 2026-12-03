import { Navigate, Route, BrowserRouter, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { SettingsProvider } from "./context/SettingsContext";
import { LanguageBoundary, LanguageProvider } from "./i18n";
import { Login } from "./pages/Login/Login";
import { Register } from "./pages/Register/Register";
import { ForgotPassword } from "./pages/ForgotPassword/ForgotPassword";
import { ResetPassword } from "./pages/ResetPassword/ResetPassword";
import { PageLoader } from "./components/PageLoader/PageLoader";
import { UserHome } from "./pages/UserHome/UserHome";
import { Monitoring } from "./pages/Monitoring/Monitoring";
import { Exercise } from "./pages/Exercise/Exercise";
import { Exercises } from "./pages/Exercises/Exercises";
import { Report } from "./pages/Report/Report";
import { Settings } from "./pages/Settings/Settings";
import { AdminDashboard } from "./pages/Admin/Dashboard/Dashboard";
import { AdminUsers } from "./pages/Admin/Users/Users";
import { AdminUserDetails } from "./pages/Admin/UserDetails/UserDetails";
import { AdminExercises } from "./pages/Admin/Exercises/AdminExercises";
import { AdminRules } from "./pages/Admin/Rules/Rules";
import { AdminLogs } from "./pages/Admin/Logs/Logs";
import { AdminSettings } from "./pages/Admin/Settings/AdminSettings";

import { tr } from "./i18n";
function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/** الدور يجي من جدول profiles في قاعدة البيانات (عبر AuthContext) — مو من الإيميل ولا من localStorage. */
function RequireAdmin({ children }: { children: ReactNode }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  if (loading) return <PageLoader label={tr("جارٍ التحقق من الصلاحيات...")} />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route
        path="/"
        element={
          <RequireAuth>
            <UserHome />
          </RequireAuth>
        }
      />
      <Route
        path="/monitoring"
        element={
          <RequireAuth>
            <Monitoring />
          </RequireAuth>
        }
      />
      <Route
        path="/exercise/:id"
        element={
          <RequireAuth>
            <Exercise />
          </RequireAuth>
        }
      />
      <Route
        path="/exercises"
        element={
          <RequireAuth>
            <Exercises />
          </RequireAuth>
        }
      />
      <Route
        path="/report"
        element={
          <RequireAuth>
            <Report />
          </RequireAuth>
        }
      />
      <Route
        path="/settings"
        element={
          <RequireAuth>
            <Settings />
          </RequireAuth>
        }
      />

      <Route
        path="/admin"
        element={
          <RequireAdmin>
            <AdminDashboard />
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/users"
        element={
          <RequireAdmin>
            <AdminUsers />
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/users/:id"
        element={
          <RequireAdmin>
            <AdminUserDetails />
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/exercises"
        element={
          <RequireAdmin>
            <AdminExercises />
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/rules"
        element={
          <RequireAdmin>
            <AdminRules />
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/logs"
        element={
          <RequireAdmin>
            <AdminLogs />
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/settings"
        element={
          <RequireAdmin>
            <AdminSettings />
          </RequireAdmin>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <AuthProvider>
          <SettingsProvider>
            <LanguageBoundary>
              <AppRoutes />
            </LanguageBoundary>
          </SettingsProvider>
        </AuthProvider>
      </BrowserRouter>
    </LanguageProvider>
  );
}

export default App;

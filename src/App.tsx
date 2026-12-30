import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppStoreProvider } from '@/store/AppStore';
import { AppShell } from '@/components/AppShell';
import { Today } from '@/pages/Today';
import { Actions } from '@/pages/Actions';
import { ActionGroupPage } from '@/pages/ActionGroup';
import { Report } from '@/pages/Report';
import { Goals } from '@/pages/Goals';
import { TierRules } from '@/pages/TierRules';
import { Customers } from '@/pages/Customers';
import { CustomerDetail } from '@/pages/CustomerDetail';
import { Login } from '@/pages/Login';

// 路由守卫：未登录则跳转到登录页
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('token');
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <ProtectedRoute>
              <AppStoreProvider>
                <AppShell />
              </AppStoreProvider>
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Today />} />
          <Route path="/actions" element={<Actions />} />
          <Route path="/actions/:group" element={<ActionGroupPage />} />
          <Route path="/report" element={<Report />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/customer/:id" element={<CustomerDetail />} />
          <Route path="/settings/tier-rules" element={<TierRules />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

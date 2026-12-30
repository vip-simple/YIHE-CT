import { useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAppStore } from '@/store/AppStore';
import { CustomerDetailModal } from './CustomerDetailModal';
import { CustomerForm } from './CustomerForm';
import { FollowUpRecordForm } from './FollowUpRecordForm';

const TABS = [
  { to: '/', label: '今日', end: true },
  { to: '/actions', label: '总览', end: false },
  { to: '/goals', label: '目标', end: false },
  { to: '/customers', label: '客户', end: false },
];

const PAGE_TITLES: Record<string, string> = {
  '/': '今日待办',
  '/actions': '客户总览',
  '/goals': '目标',
  '/customers': '客户',
  '/report': '详细分析',
  '/settings/tier-rules': '等级规则',
};

function TabIcon({ name, active }: { name: string; active: boolean }) {
  const cls = `w-6 h-6 ${active ? 'text-blue-600' : 'text-slate-400'}`;
  const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (name === '今日') {
    return <svg className={cls} viewBox="0 0 24 24" {...stroke}><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><path d="M9 12.5h6M9 16.5h4" /></svg>;
  }
  if (name === '总览') {
    return <svg className={cls} viewBox="0 0 24 24" {...stroke}><path d="M4 6h16M4 12h10M4 18h7" /><path d="M16.5 16.5l2 2 4-4.5" /></svg>;
  }
  if (name === '目标') {
    return <svg className={cls} viewBox="0 0 24 24" {...stroke}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></svg>;
  }
  return <svg className={cls} viewBox="0 0 24 24" {...stroke}><path d="M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M21 21v-2a4 4 0 00-3-3.87" /></svg>;
}

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    error, detailCustomerId, closeDetail, formState, closeForm, recordFormFor, closeRecordForm,
  } = useAppStore();
  const [menuOpen, setMenuOpen] = useState(false);

  const userStr = localStorage.getItem('user');
  const user = userStr ? JSON.parse(userStr) : null;

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  const title = PAGE_TITLES[location.pathname] || 'YIHE CT';

  return (
    <div className="min-h-screen bg-[#f5f5f7]">
      {/* 顶栏：半透明毛玻璃 */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-slate-200/60">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <h1 className="text-[17px] font-semibold text-slate-900 flex-1 truncate">{title}</h1>
          {/* 桌面端页签 */}
          <nav className="hidden md:flex items-center gap-1 mr-3">
            {TABS.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  `px-3.5 py-1.5 rounded-full text-sm transition-colors ${isActive ? 'bg-slate-900 text-white font-medium' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'}`}
              >
                {t.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <button
              onClick={() => navigate('/settings/tier-rules')}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              title="等级规则"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </button>
            <div className="relative">
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="w-8 h-8 rounded-full bg-slate-200 hover:bg-slate-300 flex items-center justify-center text-sm font-semibold text-slate-600"
                title={user?.username}
              >
                {user?.name?.charAt(0) || user?.username?.charAt(0) || 'U'}
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-40 bg-white/95 backdrop-blur rounded-2xl shadow-lg border border-slate-100 py-1.5 z-50">
                    <div className="px-3.5 py-2 border-b border-slate-100">
                      <p className="text-sm font-semibold text-slate-800">{user?.name || user?.username}</p>
                      <p className="text-xs text-slate-400">@{user?.username}</p>
                    </div>
                    <button
                      onClick={handleLogout}
                      className="w-full text-left px-3.5 py-2 text-sm text-red-500 hover:bg-red-50 rounded-b-2xl"
                    >
                      退出登录
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {error && (
        <div className="max-w-2xl mx-auto px-4 pt-3">
          <div className="bg-red-50 border border-red-100 text-red-600 text-sm px-4 py-2.5 rounded-2xl flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => window.location.reload()} className="text-red-600 underline shrink-0">重试</button>
          </div>
        </div>
      )}

      <main className="max-w-2xl mx-auto px-4 pt-4 pb-24 md:pb-8">
        <Outlet />
      </main>

      {/* 底部页签（手机）：毛玻璃 */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/85 backdrop-blur-xl border-t border-slate-200/60 z-40" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="flex">
          {TABS.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `flex-1 flex flex-col items-center gap-0.5 pt-2 pb-1.5 ${isActive ? 'text-blue-600' : 'text-slate-400'}`
              }
            >
              {({ isActive }) => (
                <>
                  <TabIcon name={t.label} active={isActive} />
                  <span className="text-[10px] font-medium">{t.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* 全局弹层：任何页面都能打开（之前漏了挂载，按钮点了没反应） */}
      {detailCustomerId && <CustomerDetailModal onClose={closeDetail} />}
      {formState && (
        <CustomerForm
          customer={formState.mode === 'edit' ? formState.customer : null}
          onClose={closeForm}
        />
      )}
      {recordFormFor && <FollowUpRecordForm customer={recordFormFor} onClose={closeRecordForm} />}
    </div>
  );
}

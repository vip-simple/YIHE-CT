import { useNavigate, useParams } from 'react-router-dom';
import { useAppStore } from '@/store/AppStore';
import { CustomerDetailModal } from '@/components/CustomerDetailModal';

// 深链接入口（/customer/:id）：内容与详情弹层一致，直接复用
export function CustomerDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { customers, loading } = useAppStore();
  const exists = !!id && customers.some((c) => c.id === id);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="px-3 py-2 flex items-center border-b border-slate-200 bg-white">
        <button onClick={() => navigate(-1)} className="text-blue-600 text-sm font-medium">
          ← 返回
        </button>
      </div>
      {loading && !exists ? (
        <div className="flex justify-center items-center h-40">
          <svg className="animate-spin h-6 w-6 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
      ) : !exists ? (
        <p className="text-center text-slate-500 text-sm mt-10">客户不存在或未加载</p>
      ) : (
        <CustomerDetailModal onClose={() => navigate(-1)} />
      )}
    </div>
  );
}

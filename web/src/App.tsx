import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { LoadingScreen } from './components/layout/CenterScreen';

// Each audience downloads only its own screens.
const CandidateApp = lazy(() => import('./features/candidate/CandidateApp'));
const AdminApp = lazy(() => import('./features/admin/AdminApp'));

export default function App() {
  return (
    <Suspense fallback={<LoadingScreen text="Loading…" />}>
      <Routes>
        <Route path="/" element={<CandidateApp />} />
        <Route path="/admin" element={<AdminApp />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

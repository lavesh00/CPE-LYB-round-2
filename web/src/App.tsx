import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/Layout';
import { LoadingBlock } from './components/ui';
import { RequireRole, useAuth } from './lib/auth';
import { ROLE_HOME } from './lib/format';
import { LoginPage, RegisterPage } from './pages/Auth';
import { LandingPage } from './pages/Landing';
import { ProfilePage } from './pages/Profile';
import { TracePage } from './pages/Trace';
import { GeneratorHome, GeneratorRewards, NewListing } from './pages/Generator';
import { CollectorBatches, CollectorHistory, CollectorNearby, CollectorQueue } from './pages/Collector';
import { RecyclerIntake, RecyclerInventory } from './pages/Recycler';
import { ListingDetailPage } from './pages/ListingDetail';
import { BatchDetailPage } from './pages/BatchDetail';
import { AdminAudit, AdminExceptions, AdminFactors, AdminOperations, AdminPartners } from './pages/Admin';

// Chart-heavy pages load on demand.
const ImpactPage = lazy(() => import('./pages/Impact'));
const AiQualityPage = lazy(() => import('./pages/AiQuality'));

function Home() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to={ROLE_HOME[user.role]} replace /> : <LandingPage />;
}

function NotFound() {
  return (
    <div className="py-20 text-center">
      <p className="label-caps">404</p>
      <h1 className="text-2xl font-semibold mt-2">This page does not exist</h1>
      <a href="/" className="text-accent hover:underline mt-4 inline-block">
        Go to your dashboard
      </a>
    </div>
  );
}

export function App() {
  return (
    <Suspense fallback={<LoadingBlock rows={6} />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/trace/:token" element={<TracePage />} />
        <Route
          element={
            <RequireRole>
              <AppLayout />
            </RequireRole>
          }
        >
          <Route path="/profile" element={<ProfilePage />} />

          <Route path="/generator" element={<RequireRole roles={['GENERATOR']}><GeneratorHome /></RequireRole>} />
          <Route path="/generator/new" element={<RequireRole roles={['GENERATOR']}><NewListing /></RequireRole>} />
          <Route path="/generator/listings/:id" element={<RequireRole roles={['GENERATOR']}><ListingDetailPage /></RequireRole>} />
          <Route path="/generator/rewards" element={<RequireRole roles={['GENERATOR']}><GeneratorRewards /></RequireRole>} />
          <Route path="/generator/impact" element={<RequireRole roles={['GENERATOR']}><ImpactPage /></RequireRole>} />

          <Route path="/collector" element={<RequireRole roles={['COLLECTOR']}><CollectorQueue /></RequireRole>} />
          <Route path="/collector/nearby" element={<RequireRole roles={['COLLECTOR']}><CollectorNearby /></RequireRole>} />
          <Route path="/collector/listings/:id" element={<RequireRole roles={['COLLECTOR']}><ListingDetailPage /></RequireRole>} />
          <Route path="/collector/batches" element={<RequireRole roles={['COLLECTOR']}><CollectorBatches /></RequireRole>} />
          <Route path="/collector/batches/:id" element={<RequireRole roles={['COLLECTOR']}><BatchDetailPage /></RequireRole>} />
          <Route path="/collector/history" element={<RequireRole roles={['COLLECTOR']}><CollectorHistory /></RequireRole>} />
          <Route path="/collector/impact" element={<RequireRole roles={['COLLECTOR']}><ImpactPage /></RequireRole>} />

          <Route path="/recycler" element={<RequireRole roles={['RECYCLER']}><RecyclerIntake /></RequireRole>} />
          <Route path="/recycler/batches/:id" element={<RequireRole roles={['RECYCLER']}><BatchDetailPage /></RequireRole>} />
          <Route path="/recycler/inventory" element={<RequireRole roles={['RECYCLER']}><RecyclerInventory /></RequireRole>} />
          <Route path="/recycler/impact" element={<RequireRole roles={['RECYCLER']}><ImpactPage /></RequireRole>} />

          <Route path="/admin" element={<RequireRole roles={['ADMIN']}><ImpactPage /></RequireRole>} />
          <Route path="/admin/operations" element={<RequireRole roles={['ADMIN']}><AdminOperations /></RequireRole>} />
          <Route path="/admin/exceptions" element={<RequireRole roles={['ADMIN']}><AdminExceptions /></RequireRole>} />
          <Route path="/admin/partners" element={<RequireRole roles={['ADMIN']}><AdminPartners /></RequireRole>} />
          <Route path="/admin/ai" element={<RequireRole roles={['ADMIN']}><AiQualityPage /></RequireRole>} />
          <Route path="/admin/factors" element={<RequireRole roles={['ADMIN']}><AdminFactors /></RequireRole>} />
          <Route path="/admin/audit" element={<RequireRole roles={['ADMIN']}><AdminAudit /></RequireRole>} />
          <Route path="/admin/listings/:id" element={<RequireRole roles={['ADMIN']}><ListingDetailPage /></RequireRole>} />
          <Route path="/admin/batches/:id" element={<RequireRole roles={['ADMIN']}><BatchDetailPage /></RequireRole>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

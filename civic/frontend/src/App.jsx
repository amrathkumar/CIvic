import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { ROLE_HOME } from "./lib/constants";
import Layout, { Loading } from "./components/Layout";
import { Login, Register } from "./pages/Auth";
import ComplaintDetail from "./pages/ComplaintDetail";
import MapPage from "./pages/MapPage";
import Notifications from "./pages/Notifications";
import CitizenDashboard from "./pages/citizen/Dashboard";
import Report from "./pages/citizen/Report";
import Queue from "./pages/authority/Queue";
import AdminOverview from "./pages/admin/Overview";
import AdminComplaints from "./pages/admin/Complaints";
import Officials from "./pages/admin/Officials";

/** Keeps the three portals apart: not signed in -> login; wrong role -> own portal. (The API enforces this too.) */
function Guard({ roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8"><Loading /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={ROLE_HOME[user.role]} replace />;
  return <Outlet />;
}

function Home() {
  const { user } = useAuth();
  return <Navigate to={ROLE_HOME[user.role]} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<Guard />}>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/complaints/:id" element={<ComplaintDetail />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route element={<Guard roles={["citizen"]} />}>
            <Route path="/citizen" element={<CitizenDashboard />} />
            <Route path="/citizen/report" element={<Report />} />
            <Route path="/citizen/map" element={<MapPage />} />
          </Route>
          <Route element={<Guard roles={["authority"]} />}>
            <Route path="/authority" element={<Queue />} />
            <Route path="/authority/map" element={<MapPage />} />
          </Route>
          <Route element={<Guard roles={["admin"]} />}>
            <Route path="/admin" element={<AdminOverview />} />
            <Route path="/admin/complaints" element={<AdminComplaints />} />
            <Route path="/admin/officials" element={<Officials />} />
            <Route path="/admin/map" element={<MapPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

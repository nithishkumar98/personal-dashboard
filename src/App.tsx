import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from "react-router-dom";
import { HOSTED } from "@/lib/supabase";

// Hosted artifact pages can't use path URLs, so routing stays in memory there.
const Router = HOSTED ? MemoryRouter : BrowserRouter;
import { Toaster } from "sonner";
import { AuthGate } from "@/components/Auth";
import { Layout } from "@/components/Layout";
import { DataProvider } from "@/lib/data";
import OverviewPage from "@/pages/Overview";
import GoalsPage from "@/pages/Goals";
import ExpensesPage from "@/pages/Expenses";
import KanbanPage from "@/pages/Kanban";
import DebtPage from "@/pages/Debt";
import DietPage from "@/pages/Diet";
import HealthPage from "@/pages/Health";
import SettingsPage from "@/pages/Settings";

export default function App() {
  return (
    <>
      <Toaster richColors position="top-right" />
      <AuthGate>
        <DataProvider>
          <Router>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<OverviewPage />} />
                <Route path="goals" element={<GoalsPage />} />
                <Route path="expenses" element={<ExpensesPage />} />
                <Route path="tasks" element={<KanbanPage />} />
                <Route path="debt" element={<DebtPage />} />
                <Route path="diet" element={<DietPage />} />
                <Route path="health" element={<HealthPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Router>
        </DataProvider>
      </AuthGate>
    </>
  );
}

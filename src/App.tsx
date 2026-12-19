import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@/app/ThemeProvider";
import { AppShell } from "@/app/AppShell";
import { Dashboard } from "@/modules/Dashboard";
import { Finance } from "@/modules/Finance";
import { Calendar } from "@/modules/Calendar";
import { Wishlist } from "@/modules/Wishlist";
import { Mood } from "@/modules/Mood";
import { Custom } from "@/modules/Custom";
import { Settings } from "@/modules/Settings";
import { Profile } from "@/modules/Profile";
import { FlatPage } from "@/flat/FlatPage";
import { CityPage } from "@/city/CityPage";
import { CityAssignmentsProvider } from "@/city/assignments";

export function App() {
  return (
    <ThemeProvider>
      <CityAssignmentsProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<CityPage />} />
              <Route path="uebersicht" element={<Dashboard />} />
              <Route path="finanzen" element={<Finance />} />
              <Route path="kalender" element={<Calendar />} />
              <Route path="wuensche" element={<Wishlist />} />
              <Route path="mood" element={<Mood />} />
              <Route path="wohnung" element={<FlatPage />} />
              <Route path="custom" element={<Custom />} />
              <Route path="einstellungen" element={<Settings />} />
              <Route path="profil" element={<Profile />} />
              <Route path="*" element={<CityPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </CityAssignmentsProvider>
    </ThemeProvider>
  );
}

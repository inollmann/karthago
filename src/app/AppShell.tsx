import { Outlet } from "react-router-dom";
import { Sidebar } from "@/app/Sidebar";
import { TopBar } from "@/app/TopBar";

export function AppShell() {
  return (
    <div className="app">
      <Sidebar />
      <TopBar />
      <main className="main" id="main">
        <Outlet />
      </main>
    </div>
  );
}

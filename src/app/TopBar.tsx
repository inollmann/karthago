import { useLocation } from "react-router-dom";
import { useTheme } from "@/app/ThemeProvider";
import { Search, Plus, Sun, Moon, Bell, Command } from "@/components/icons";
import { titleForPath } from "@/app/modules";

export function TopBar() {
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  const current = titleForPath(pathname);

  return (
    <header className="topbar">
      <div className="crumbs">
        <span>Karthago</span>
        <span className="sep" aria-hidden="true">/</span>
        <span className="now">{current}</span>
      </div>

      <label className="scan">
        <Search />
        <input
          id="scan-input"
          type="search"
          placeholder="Alle Loops durchsuchen — Termine, Buchungen, Wünsche"
          aria-label="Alle Loops durchsuchen"
        />
        <kbd>
          <Command size={11} />K
        </kbd>
      </label>

      <div className="topbar-actions">
        <button
          className="icon-btn"
          type="button"
          aria-label={theme === "dark" ? "Light-Modus aktivieren" : "Dark-Modus aktivieren"}
          onClick={toggle}
          title={theme === "dark" ? "Light-Modus" : "Dark-Modus"}
        >
          {theme === "dark" ? <Sun /> : <Moon />}
        </button>
        <button className="icon-btn" type="button" aria-label="Benachrichtigungen" title="Benachrichtigungen">
          <Bell />
        </button>
        <button
          className="btn btn--primary"
          type="button"
          onClick={() => document.getElementById("scan-input")?.focus()}
        >
          <Plus />
          Schnell
        </button>
      </div>
    </header>
  );
}

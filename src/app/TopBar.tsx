import { useLocation } from "react-router-dom";
import { QuickAdd } from "@/app/QuickAdd";
import { SearchBox } from "@/app/SearchBox";
import { useTheme } from "@/app/ThemeProvider";
import { Sun, Moon } from "@/components/icons";
import { titleForPath } from "@/app/modules";

export function TopBar() {
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  const current = titleForPath(pathname);

  return (
    <header className="topbar">
      <div className="crumbs">
        <span className="root">Karthago</span>
        <span className="sep" aria-hidden="true">/</span>
        <span className="now">{current}</span>
      </div>

      <SearchBox />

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
        <QuickAdd />
      </div>
    </header>
  );
}

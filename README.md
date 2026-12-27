<p align="center"><img src="public/brand/karthago-logo-stacked.svg" alt="Karthago" width="240"></p>

# Karthago

Karthago is a personal, modular, self-hosted organisation tool for the household. It covers finances, calendar, wish lists, mood tracking and the smart home, with user-defined custom modules planned. It opens on a 3D model of ancient Carthage in which each landmark leads to a module.

> Status: early. The app shell, the 3D start page, the overview dashboard, finances, calendar, wish lists, mood tracking, a first version of the smart home interface with Home Assistant control and a password login exist. Custom modules are still a placeholder.

The GUI is in German for now; English will follow. Code and documentation are in English.

## Features

- **3D start page:** Punic Carthage (c. 150 BC). Hover a landmark to highlight it, click it to open its module. Small details such as fires and banners show each module's live status. Phones get a fixed portrait view. See [docs/city.md](docs/city.md).
- **Modules:**

  | Module | Status |
  |---|---|
  | Übersicht (overview dashboard) | Works: net worth, spending, mood of the last 7 days, wishes, week, purchases and next events from the other modules |
  | Finanzen | Works: fixed costs, income, assets with interest, possessions, purchases with filters, budgets, ring chart, Sankey, net worth over time with projection, what deductible costs really cost after tax (German rules). Receipts are not attached yet |
  | Kalender | Works: month view, one-off, multi-day and recurring events, categories with colours, people, birthdays with reminders |
  | Wunschlisten | Works: several lists, wishes with priority and notes, model options with price, link and note, totals, search on idealo.de |
  | Mood-Tracker | Works: daily rating by mouse, touch or keyboard, year view, monthly averages, comparison of years |
  | Wohnung (smart home in a 3D model of the flat) | First version, controls Home Assistant, demo without it. See [docs/flat.md](docs/flat.md) |
  | Custom-Module | Placeholder |

- **Search** over events, birthdays, purchases, fixed costs and wishes, from every page (Ctrl+K or ⌘K). A hit opens its entry.
- **Quick entry:** the "+" in the top bar adds a purchase, an event or a wish from every page.
- **Assignment of landmarks to modules**, configurable in *Einstellungen → Stadt*.
- **Installable:** over HTTPS, browsers can install Karthago as an app on phones and PCs. See [docs/deployment.md](docs/deployment.md#install-as-an-app).
- **Dark mode** (the default) and **light mode**. The city is shown at dusk in dark mode and by day in light mode.

## Tech stack

- React 19, TypeScript, Vite 7, React Router 7
- three.js with React Three Fiber and drei for the 3D scene
- lucide-react icons, Inter Variable font
- A small Node.js server without dependencies (files and login), in a container image for x86-64 and ARM64
- Planned: a backend with PostgreSQL

## Getting started

Requires Node.js 20.19 or later, or 22.12 or later.

```bash
npm install
```

```bash
npm run dev
```

The dev server listens on all interfaces at port 5173, so phones on the same network can open it too.

| Script | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | Type-check only |
| `npm run test:server` | Test the server and its login |
| `npm run test:app` | Test the logic of the modules (e.g. recurring events) |
| `npm run pack:homeassistant` | Build and pack a local Home Assistant app |
| `npm run check:private` | Check that no file contains data of your own home |

## Your own flat or house

The repository shows an invented example flat. Describe your own home in `home/home.json`, which git ignores, and optionally add a 3D model. Without one, a simple model is built from the room sizes. See [docs/flat.md](docs/flat.md#your-own-home).

## Hosting

Karthago is meant to run anywhere: on a home server, a NAS, a single-board computer or a regular PC, with x86-64 or ARM64. With Docker:

```bash
docker compose up -d --build
```

It then answers on port 8080, asks for the password from the file `.env`, and reads your own home from the folder `home/`. It also runs as a Home Assistant app. See [docs/deployment.md](docs/deployment.md).

Karthago is built for the home network or a VPN such as Tailscale. Do not expose it to the internet.

The 3D views are rendered by the browser, so the server needs very little power.

## Project structure

```
src/
  app/        App shell: sidebar, top bar, theme, module registry
  city/       3D start page (page, building registry, assignments, status)
    scene/    three.js scene: terrain, environment, landmarks, details
  flat/       Module "Wohnung" (page, panel, home loader, client)
    scene/    three.js scene: model, lamps, camera, touch control
  components/ Shared UI components and charts
  modules/    One file per module page
  data/       Loading and saving of the stored documents
  styles/     Design tokens, base styles, app and city styles
public/brand/ Logo variants (SVG)
examples/home/ Invented example home
home/         Your own home (git-ignored, create it yourself)
server/       Server of the container image: files and login
homeassistant/ Home Assistant app around the same image
scripts/      Tooling (logo generator, 3D model optimiser, privacy check, app packing, releases)
docs/         Technical documentation
PRODUCT.md    Product definition, principles and constraints
```

## Brand assets

All logo files live in `public/brand/`:

| File | Content |
|---|---|
| `karthago-icon.svg` | Icon: the round harbour of Carthage with a built-in K |
| `karthago-logo-horizontal.svg` | Icon with the name beside it |
| `karthago-logo-stacked.svg` | Icon with the name below |
| `karthago-icon-small.svg` | Simplified icon for small sizes (favicon, sidebar) |
| `karthago-wordmark.svg` | Name only |
| `app-icon-*.png` | Icons of the installed app, white on black |

- **Colour:** every SVG file is single-colour. It renders black, or white when the system is in dark mode. In the app, the icon and wordmark are applied as CSS masks, so they take the current text colour.
- **Wordmark:** Cinzel Bold converted to outlines (SIL Open Font License 1.1). No font file is shipped.
- **Changes:** the files are generated by `scripts/brand/generate-logo.mjs`. Edit the geometry there and regenerate; the script header explains how. Then run `scripts/brand/generate-app-icons.mjs` for the PNG icons.

## Design principles

The interface has a black-and-white base. The accent colour `#19f7c7` is used only for deliberate signals, and full colour is reserved for data and the 3D city. The data stays on the user's own hardware, and no runtime assets are loaded from third parties. See [PRODUCT.md](PRODUCT.md) for details.

## License

Karthago is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). This is not an open source license in the strict sense.

- **Allowed:** using, changing and sharing it for noncommercial purposes. This includes private use as well as charities, schools, public research and government institutions. Copies must include the license and its `Required Notice` line.
- **Not allowed:** any commercial use. For a commercial license, please open an issue.

Third-party packages keep their own licenses.

The copyright line at the top of [LICENSE.md](LICENSE.md) also appears on the settings page and in every build (`vite.license.ts`).

# Product

## Platform

web

## Stack

- Frontend: React + Vite + TypeScript, a classic web stack. This was confirmed in the app shell interview and replaces the earlier React Native idea from IDEA.md.
- 3D start page: three.js via React Three Fiber and drei. The scene is generated procedurally in code and ships no model or image assets. See [docs/city.md](docs/city.md).
- Database: PostgreSQL
- Deployment: self-hosted Docker container. Development happens on an x86 PC; the target device is a Raspberry Pi 5 (8 GB) with an NVMe SSD.

## Users

- A single user (the developer) or their household. Planned as a single-user app for now.
- Used mainly in the browser on a PC or laptop. It must also be reachable from a phone and other devices on the home network (confirmed in the interview).

## Product Purpose

A personal planning tool for the household. It brings five areas of everyday life together in one self-hosted place:

- Finances: spending, income, assets, possessions, purchases and budgets.
- Calendar: appointments, birthdays and reminders.
- Wish lists, with optional price comparison.
- Mood tracking.
- The smart home: controlling Home Assistant devices.

Success means that all personal planning data stays under the user's control on their own hardware. It can be reached from any device and managed without external dependencies.

## Positioning

An integrated personal planning system that keeps finances, appointments, wishes and mood in one consistent data model. Custom modules let the user adapt it to their own needs. It is fully self-hosted and keeps the data sovereign. Comparable tools cover only one of these areas, or they put the data on someone else's servers.

## Operating Context

- Runs as a Docker container on the Raspberry Pi 5 (8 GB RAM, NVMe SSD) on the home network, reached by browser from PC, laptop and phone.
- Other services on the Pi: Home Assistant, Pi-hole and a concert planner app (github.com/inollmann/konzertplaner, which also uses PostgreSQL).
- Karthago runs on its own but must be able to share a Postgres container with other apps.
- Development happens in a container on a regular x86 PC.
- The deployment setup is still open. The options are:
  1. Home Assistant OS, with Pi-hole, the concert planner and Karthago as Home Assistant apps
  2. Everything as Docker containers side by side (some Home Assistant features are then missing)
  3. Proxmox with one VM for HAOS and one for Docker
- 3D rendering happens on the client device. The Pi only serves static files, so the start page puts no extra load on it.

## Capabilities and Constraints

Confirmed modules (from IDEA.md):

- **Finance planner:**
  - Recurring expenses (weekly, monthly, quarterly, yearly) with categories such as food, housing and insurance.
  - Income sources.
  - Cash and investments (accounts, securities, real estate) with an estimated annual interest rate.
  - Possessions such as a car, furniture or a PC.
  - Purchases with an optional receipt attached, recorded as single items or a total amount. The purchase history can be filtered.
  - Charts wherever useful: net worth over time, household ring chart, Sankey.
  - Several budgets, each with a freely chosen set of categories.
- **Calendar:**
  - Events with categories and configurable colours.
  - A birthday list with an adjustable reminder (days in advance).
  - One-off and recurring events, with optional start and end times and the people involved.
- **Wish lists:**
  - An item (e.g. a phone) with several model options and note fields.
  - Optionally, a free Idealo API for the current price and a link that opens the Idealo price comparison in the browser. This is unconfirmed and only applies if such an API exists.
- **Mood tracker:**
  - A daily mood rating from 0 to 10.
  - Yearly charts, year-over-year comparisons and yearly and monthly averages.
  - A colour scale from 0 = dark red to 10 = dark green.
- **Flat (smart home):**
  - Controls Home Assistant devices through an immersive 3D model of the user's flat. It must be simpler, faster and more comfortable than the existing Home Assistant dashboard.
  - A first version of the interface exists with demo data. See [docs/flat.md](docs/flat.md).
  - Deployment, HTTPS, login and the connection to Home Assistant are deliberately postponed.
  - The home is described by data, not code: rooms, devices and an optional 3D model live in the git-ignored folder `home/`. The repository only contains an invented example, so anyone can set up their own flat or house.

**Start page (3D city):**

- The app opens on a 3D model of Punic Carthage (c. 150 BC), based on common historical reconstructions.
- Landmark buildings stand for modules. Hovering a landmark highlights it, and clicking it opens the module.
- Each landmark has a small detail that fits its purpose and shows the assigned module's live status through its colour, e.g. an altar fire, a harbour banner or market awnings. The building itself is never recoloured.
- Default assignment:

  | Landmark | Module |
  |---|---|
  | Temple of Eshmun on the Byrsa | Overview dashboard |
  | Trade harbour | Finances |
  | Admiralty island in the Kothon | Settings |
  | Agora | Calendar |
  | Market quarter | Wish lists |
  | Gardens of Megara | Mood |
  | Hannibal quarter (residential quarter on the Byrsa slope) | Flat |
  | New quarter (construction site) | Custom modules |

- The user can reassign any landmark in Settings. Custom and imported modules default to the new quarter.
- The overview dashboard is kept as a regular module that combines content from several modules. It is no longer the start page.
- The sidebar stays visible on the start page, collapsed to icons, with labels on hover.
- On phones the scene is a fixed portrait view that is rendered on demand. Landmarks stay tappable.

Immature ideas (explicitly open, not decided):

- **Custom modules:** modules the user creates in the app, each with its own field schema and charts. The creation flow must be elegant, intuitive and functional. The module editor generates a complete config file per module, and modules can be imported from a config file. The implementation concept is still open. Two examples from IDEA.md show what the schema must support:
  - **Job applications:**
    - Fields: company, application date, attached application documents, salary or estimated salary.
    - Optional fields: collective agreement, benefits.
    - Status as chips: open, offer received, rejected by the company, rejected by me, accepted.
    - The furthest stage reached in the process.
  - **Flat search:**
    - Fields: city, district, address, size, a sample image, cold rent, service charges, energy consumption, heating type, link to the listing.
    - Computed fields: warm rent (cold rent + service charges) and price per m².
  - Both need charts built from their fields. The schema therefore needs typed fields (text, number, money, date, file, image, link), chip/enum fields and computed fields.
- **Scaling:** the app is single-user for now. Multi-user support and possibly monetisation should be kept in mind during development. The next step is merging several finance plans (families or couples).

## Brand Commitments

- Name: Karthago.
- Logo: the circular naval harbour of Carthage (the Kothon) seen from above, with a "K" built into it.
  - The stem of the K is the axis of the harbour, with a tower at each end.
  - The west half shows the ring of ship sheds and the ships docked at the quay.
  - At the centre stands the admiralty island with its building. A causeway with battlements leads to the harbour mouth in the east, between two curved breakwaters.
  - The wordmark is a classical capital serif (Cinzel), and its "A" has no crossbar.
  - The logo is a single-colour SVG that works on dark and light backgrounds. It is based on a generated draft chosen by the user, then cleaned up and slightly simplified: no ships or current lines at the entrance, and no hard artefact edges.
  - Variants live in `public/brand/` and are generated by `scripts/brand/generate-logo.mjs`:

    | File | Content |
    |---|---|
    | `karthago-icon.svg` | Icon only |
    | `karthago-logo-horizontal.svg` | Icon with the name beside it |
    | `karthago-logo-stacked.svg` | Icon with the name and an ornament line below |
    | `karthago-icon-small.svg` | Reduced detail for sizes below about 48 px (favicon, sidebar) |
    | `karthago-wordmark.svg` | Name only |

  - In the app, the logo at the top of the sidebar leads to the 3D city.
- Layout: clean, modern, dynamic and flexible.
- Black-and-white base: dark mode is a black background with white text, and light mode is the reverse.
- The accent colour `#19f7c7` is used only for deliberate highlights. It is kept rare on purpose so that it keeps its effect.
- The full colour spectrum is reserved for data visualisation and special purposes. The 3D city is one of these: it uses natural colours, with the accent only on the hover outline.
- GUI language: German for now. English is planned for later. Documentation and code are in English.

## Evidence on Hand

- IDEA.md: a detailed feature and requirements list written by the user (summarised above). It is a hypothesis, confirmed by the interview where the interview covered it. The file is git-ignored and lives only in the local working tree.
- The concert planner app (github.com/inollmann/konzertplaner) serves as the reference for sharing the database.
- There are no testimonials, customers, prices or benchmarks. Do not invent any of these.

## Product Principles

- Data sovereignty: all data lives on the user's own hardware. External services such as Idealo are only ever an optional extra, never a requirement. This also applies to the 3D scene, which loads nothing from third-party servers.
- One place for everything: finances, appointments, wishes and mood share one consistent data model and one way of working.
- The app adapts: a custom field schema (custom modules) should be possible, so that Karthago adapts to the user rather than the other way round.
- Plan for scale: the data model and the architecture stay ready for multiple users and for merging finance plans, even though only one person uses the app today.
- Restrained design: a black-and-white base, the accent only where it is deliberate, and colour only for data.

/* The pages the server writes itself, all in German like the app. */
const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(base, title, body) {
  return `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#030303" media="(prefers-color-scheme: dark)" />
    <meta name="theme-color" content="#f4f4f4" media="(prefers-color-scheme: light)" />
    <meta name="robots" content="noindex" />
    <title>${title} · Karthago</title>
    <link rel="icon" href="${base}brand/karthago-icon-small.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="${base}brand/app-icon-apple-180.png" />
    <link rel="manifest" href="${base}manifest.webmanifest" crossorigin="use-credentials" />
    <link rel="stylesheet" href="${base}auth/login.css" />
  </head>
  <body>
    <main>
      <img src="${base}brand/karthago-logo-stacked.svg" alt="Karthago" width="150" height="150" />
${body}
    </main>
  </body>
</html>
`;
}

/** @param {{ base: string, next: string, message?: string, error?: boolean }} o */
export function loginPage({ base, next, message, error }) {
  const note = message ? `      <p class="message${error ? " error" : ""}" role="${error ? "alert" : "status"}">${escape(message)}</p>\n` : "";
  return page(
    base,
    "Anmelden",
    `      <form method="post" action="${base}auth/login">
        <input class="hidden" type="text" name="username" value="karthago" autocomplete="username" tabindex="-1" aria-hidden="true" />
        <input type="hidden" name="next" value="${escape(next)}" />
        <label for="password">Passwort</label>
        <input id="password" type="password" name="password" autocomplete="current-password" required autofocus />
        <button type="submit">Anmelden</button>
      </form>
${note}`,
  );
}

export function setupPage(base) {
  return page(
    base,
    "Kein Passwort",
    `      <p>Karthago ist gesperrt, weil kein Passwort festgelegt ist.</p>
      <p class="message">In Home Assistant: in der App unter Konfiguration ein Passwort eintragen. Sonst die Umgebungsvariable KARTHAGO_PASSWORD setzen. Danach Karthago neu starten.</p>
`,
  );
}

/** Kept by the service worker (worker.mjs) and shown in place of any page, so the link leads to the same address. */
export function offlinePage(base) {
  return page(
    base,
    "Nicht erreichbar",
    `      <p>Karthago ist gerade nicht erreichbar.</p>
      <p class="message">Prüfe, ob das Gerät im Heimnetz oder mit dem VPN verbunden ist und ob der Server läuft.</p>
      <a class="button" href="">Erneut versuchen</a>
`,
  );
}

# Deployment

Karthago runs on any x86-64 or ARM64 machine: as a container or as a Home Assistant app. Both use the same image, with a small Node.js server and no further packages.

Karthago asks for a password before it shows anything (see [Login](#login)). It is still meant for the home network or a VPN, not for the open internet.

All ways serve the same build. Your own files (`home.json`, `model.glb`, see [flat.md](flat.md#your-own-home)) are never part of it. They are read from a folder at runtime; without them the example flat is shown.

## Container

There is no published image yet, so build it from a clone of the repository:

1. Put the password into a file `.env` next to `compose.yaml`. Git ignores it.

   ```
   KARTHAGO_PASSWORD=your password
   ```

2. Start it.

   ```bash
   docker compose up -d --build
   ```

Karthago then answers on port 8080. [compose.yaml](../compose.yaml) mounts the folder `home/` read-only at `/config`. The files must be readable for user 1000.

| | |
|---|---|
| Port | 8080 (`PORT`) |
| Own files | `/config` (`KARTHAGO_HOME`), only `*.json` and `*.glb` are served |
| Data | `/data` (`KARTHAGO_DATA`): sessions and the data of the modules in `store/`. Keep it in a volume and back it up |
| User | 1000. Started as root, the server hands `/data` to user 1000 and drops its root rights |
| Writable paths | `/data` and `/tmp`, so the container can be read-only |
| Health | `/auth/health`, also used by the Docker health check |

The variables of the server are described in [server/config.mjs](../server/config.mjs).

## Home Assistant

This needs Home Assistant OS or a supervised installation. The folder [homeassistant/](../homeassistant) describes the app; it wraps the same image.

### As a local app

This way needs no registry and no public repository.

1. Pack the app. The result is in `build/homeassistant/karthago/`.

   ```bash
   npm run pack:homeassistant
   ```

2. Copy the folder `karthago` into the folder for local apps on Home Assistant, for example with the app *Samba share* (share `local_apps`, `addons` in older versions).
3. In the app store, choose *Check for updates* in the menu. Install *Karthago* under *Local apps*.
4. Enter a password in the app's configuration, then start it.
5. For your own home, copy `home.json` and `model.glb` into `local_karthago` in the share `app_configs` (`addon_configs` in older versions). Home Assistant creates the folder when the app is installed.

Karthago answers on port 8070; it can be changed in the app's configuration.

To update, raise the version in `package.json` and `homeassistant/config.yaml`, pack and copy again. Home Assistant then offers the update. With an unchanged version, use *Rebuild* in the app's menu.

### From the repository

1. In the app store, open *Repositories* in the menu and add `https://github.com/inollmann/karthago`.
2. Install *Karthago*, enter a password in its configuration and start it.
3. For your own home, copy `home.json` and `model.glb` into the folder of the app that ends in `_karthago` in the share `app_configs`.

New versions appear as updates, or install themselves (see [Automatic updates](#automatic-updates-in-home-assistant)).

### Smart home

The app has `homeassistant_api` set, so it reaches Home Assistant through the Supervisor without a token of its own. Outside Home Assistant, set `KARTHAGO_HA_URL` (such as `http://homeassistant.local:8123`) and `KARTHAGO_HA_TOKEN` or `KARTHAGO_HA_TOKEN_FILE` with a long-lived access token. Without them the flat view shows the demo.

The server (`server/ha.mjs`) keeps one WebSocket connection. It passes on only the entities named in `home.json`, and only a few of their attributes, and turns only the commands of the flat view into service calls. The browser never sees the token.

## Without a container

Karthago needs Node.js 20.19 or later. After `npm run build`, start the server from the repository:

```bash
KARTHAGO_PASSWORD='your password' KARTHAGO_HOME=home KARTHAGO_DATA=data node server/main.mjs
```

`dist/` alone is a static site and can also be put on another web server, but then that server has to restrict access, answer unknown paths with `index.html` and serve your own files under `home/`.

## Login

- One password per installation. It comes from `KARTHAGO_PASSWORD`, from the file named in `KARTHAGO_PASSWORD_FILE`, or, as a Home Assistant app, from the app's options. It needs at least 8 characters; without one, everything stays locked.
- Without a session, only the login page, its style sheet, the logo, `/auth/health` and what a browser needs to install the app (manifest, service worker, offline page) are served. Everything else, including the own home, needs a session.
- A session lasts 30 days from the last use. *Profil → Abmelden* ends it. Changing the password ends all of them.
- After five wrong passwords, the next attempt waits 30 seconds, and each further mistake doubles the wait, up to 15 minutes. Behind a proxy all clients share one address, so the wait applies to all of them.
- The password is never stored. The server keeps a key derived with scrypt and, for each session, the hash of its token in `/data`.
- The session cookie is `HttpOnly` and `SameSite=Lax`, and `Secure` when the proxy reports HTTPS (`X-Forwarded-Proto`).
- `KARTHAGO_AUTH=off` turns the login off, for use behind a proxy that has its own login.

## Below a path

The path is set at build time:

```bash
KARTHAGO_BASE=/karthago/ npm run build
```

For the image, use `--build-arg KARTHAGO_BASE=/karthago/`. The reverse proxy must then remove the path before it forwards a request. Ingress of Home Assistant assigns its path at runtime and is not supported.

## HTTPS and access from outside

The server speaks plain HTTP, so the password is sent unencrypted in the home network unless a reverse proxy or a VPN adds encryption. Tailscale encrypts every connection between your devices.

With [Tailscale](https://tailscale.com), *Serve* does both and stays within your own network of devices:

```bash
tailscale serve --bg --https=8444 http://127.0.0.1:8080
```

Run it on the machine that runs Karthago. On Home Assistant OS, Tailscale is an app of its own, so the command has to run inside its container. This works in the terminal of the app *Advanced SSH & Web Terminal* with *Protection mode* off:

```bash
docker exec app_a0d7b954_tailscale /opt/tailscale serve --bg --https=8444 http://127.0.0.1:8070
```

Older versions of Home Assistant name the container `addon_a0d7b954_tailscale`. The address is then `https://<name of the device>.<tailnet>.ts.net:8444`. HTTPS certificates have to be enabled once in the admin console of Tailscale, under *DNS*. The option `share_homeassistant` of the Tailscale app is not needed for this; it shares Home Assistant itself.

Do not use *Funnel*: it makes the same address public to the whole internet.

## Install as an app

Browsers can install Karthago, so that it gets its own icon and opens in its own window without the address bar. This needs HTTPS (see above); over plain HTTP, most browsers only create a bookmark.

| Browser | How to install |
|---|---|
| Chrome, Edge on a PC | Install icon in the address bar |
| Chrome on Android | Menu, *Add to home screen*, *Install* |
| Safari on iPhone and iPad | Share, *Add to Home Screen* |
| Safari on macOS | File, *Add to Dock* |

The installed app may ask for the password once more, because some systems keep its cookies apart from those of the browser.

The app needs a connection to the server. Without one, it shows a page that says so. The service worker (`server/worker.mjs`) keeps only that page on the device, never the own home or data of the modules.

## Releases

Merging into `main` is the only step. The workflow [release.yml](../.github/workflows/release.yml) then does the rest:

1. It runs the tests, builds the image and starts it once. Pull requests get the same check.
2. If something that belongs to the app has changed since the last version, it raises the last part of the version. Changes to documentation, tests or tools alone release nothing.
3. It publishes the image for both platforms to `ghcr.io/inollmann/karthago`.
4. Only then does it commit the version, the changelog and the tag to `main`. Home Assistant reads the version from there, so it never offers one without an image.

If a step fails, nothing changes for Home Assistant; the installed version keeps running.

For a new minor or major version, start the workflow by hand (*Actions → Release → Run workflow*) or raise `version` in `package.json` as part of a pull request. The other files follow. Do not push tags by hand.

The workflow pushes to `main`, so a branch protection there has to let GitHub Actions through. The package on GitHub must be public, so that Home Assistant can pull it without a login.

### Automatic updates in Home Assistant

Switch on *Auto update* on the page of the app, once. Home Assistant looks for new versions and installs them by itself; this can take a day or more. To get one at once, choose *Check for updates* in the menu of the app store. The changelog is on the page of the app, the running version in Karthago under *Einstellungen → System*.

To go back, restore the app from a backup of Home Assistant.

## Data of the modules

Until the PostgreSQL backend exists, each module keeps one JSON document in `/data/store/<module>.json` (`server/store.mjs`). A save names the version it is based on, so two devices do not overwrite each other, and nothing can be edited before the document was loaded (`src/data/document.ts`). The dev server keeps them in `.data/`, which git ignores. As a Home Assistant app, `/data` is part of the app's backups.

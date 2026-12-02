# Tour Studio

Create interactive screenshot tours and animations, then share them as standalone HTML, MP4, or WebM files.

Tour Studio includes a browser-based editor, a six-step CRM sample, screenshot editing, click highlights, and animation exports. The screen-and-play logo appears in the editor, sample viewer, and browser tabs. Drafts and uploaded images stay in your browser until you export them.

## Run locally

```powershell
npm ci
npm run dev
```

Open [Tour Studio](http://127.0.0.1:5174/admin.html) or the [public sample](http://127.0.0.1:5174/).

## Run with Docker

Install Docker Desktop with Linux containers and Docker Compose enabled. From this directory, run:

```powershell
docker compose up -d --build --wait
```

Open [Tour Studio in Docker](http://127.0.0.1:8080/admin.html) or the [public sample in Docker](http://127.0.0.1:8080/). By default, [compose.yaml](compose.yaml) binds the port to this computer only. Set `APP_HOST` to enable Wi-Fi sharing as described below.

The [Dockerfile](Dockerfile) installs locked dependencies with `npm ci`, runs the unit tests, and builds both Vite entries using Node 24. Only the production build is copied into a non-root Nginx container. Local dependencies, generated exports, videos, test results, and environment files are excluded from the build context by [.dockerignore](.dockerignore). The container serves static files on port 8080; `/healthz` is used by the container health check.

```powershell
docker compose ps
docker compose logs -f app
docker compose down
```

Run `docker compose up -d --build --wait` again after source changes. To choose another host port, set it before starting:

```powershell
$env:APP_PORT = '8081'
docker compose up -d --build --wait
```

Drafts and uploaded screenshots remain in this browser's IndexedDB, so no Docker volume or database service is required. Browser storage is separate for each hostname, port, and browser profile: the Docker URL will have a different draft library from the development URL. Use the same URL to return to existing drafts, and download exports before clearing browser data. Stopping or rebuilding the container does not clear browser drafts. Video encoding requires localhost or HTTPS; the editor and HTML exports also work over local-network HTTP.

To use Docker without Compose:

```powershell
docker build -t tour-studio:local .
docker run -d --name tour-studio -p 127.0.0.1:8080:8080 tour-studio:local
docker stop tour-studio
docker rm tour-studio
```

## Share with people on the same Wi-Fi

Keep this computer awake and connected to the same local network as your visitors. They can open Tour Studio from a phone, tablet, or computer without installing Node or Docker. Use a trusted network: the app has no sign-in, so people who can reach its port can open it.

### Option 1: Docker (recommended)

Run in PowerShell from the project directory:

```powershell
$env:APP_HOST = '0.0.0.0'
docker compose up -d --build --wait
```

Find your **Wi-Fi adapter's IPv4 address**, rather than a Docker, WSL, or VPN adapter address:

```powershell
ipconfig
```

For example, if the Wi-Fi IPv4 address is `192.168.1.100`, share these URLs:

- Editor: `http://192.168.1.100:8080/admin.html`
- Sample tour: `http://192.168.1.100:8080/`

Replace that example address with your computer's actual address. `localhost`, `127.0.0.1`, and `0.0.0.0` are not the URLs to send to another device. If you changed `APP_PORT`, use that port in the shared link. Your Wi-Fi address can change when you reconnect.

`APP_HOST=0.0.0.0` listens on all host network interfaces. You can instead bind `APP_HOST` to the specific Wi-Fi IPv4 address to limit the interface; update it if that address changes. See [Docker's published-port documentation](https://docs.docker.com/engine/network/port-publishing/).

To save your choice for future terminal sessions, copy [.env.example](.env.example) to `.env` **if you do not already have that file**, then edit `APP_HOST` and `APP_PORT`. Existing PowerShell environment variables take precedence over `.env`. The `.env` file is ignored by Git and is not included in the image.

To return to access from this computer only:

```powershell
$env:APP_HOST = '127.0.0.1'
docker compose up -d --wait
```

If you saved settings in `.env`, also set its `APP_HOST` back to `127.0.0.1`. `docker compose down` stops the app completely.

### Option 2: Node without Docker

For a local demonstration of the built app:

```powershell
npm ci
npm run build
npm run preview:lan
```

Share `http://YOUR-WIFI-IP:5175/admin.html`. Keep that terminal running and press Ctrl+C to stop sharing. For development with live source updates, run `npm run dev:lan` instead and share `http://YOUR-WIFI-IP:5174/admin.html`. These commands keep their stated port and exit if it is already in use. The existing `npm run dev` and `npm run preview` commands remain local to this computer. Use Docker for ongoing hosting; Vite preview is for checking a build.

### Drafts, downloads, and video

Everyone gets their own browser-local draft library. Hosting the app does not share your drafts or uploaded screenshots, and opening the Wi-Fi URL on the host also uses a different library from `localhost`. To show someone a finished tour, send **Download HTML**, **Download animation HTML**, or an exported video. The downloaded files work without this host remaining online.

**Download HTML** offers the interactive tour and three animation layouts. **Download animation HTML** opens the same three animation layouts from the Animation tab. Choose **Full-screen animation** for play/pause and a full-screen toggle, **Title, description and controls** for a titled player with an optional introduction, or **Animation only** for automatic playback with timed pop-ups.

To move an editable draft between browsers or devices, choose **Export project** in the editor. The `.tour.zip` contains the draft, animation settings and every original screenshot in the library. On the destination device, open the project list and choose **Import project**. Each import creates a separate local draft.

Over Wi-Fi HTTP, visitors can create and save drafts, upload screenshots, preview tours and animations, and download HTML. MP4/WebM encoding needs a browser that supports [VideoEncoder in a secure context](https://developer.mozilla.org/en-US/docs/Web/API/VideoEncoder). For video export, use localhost on the host computer or put the app behind HTTPS with a certificate trusted by every client. An untrusted self-signed certificate or changing the URL text to `https://` is not an HTTPS setup. The app shows a specific message when Wi-Fi HTTP prevents video encoding.

### If another device cannot connect

- Check the Wi-Fi IPv4 address and port, and keep the host awake with Docker or the Node terminal running.
- Both devices must be on a network that allows communication between clients. Guest Wi-Fi, access-point/client isolation, and VPN routing can prevent this.
- If Windows prompts, allow Docker Desktop, or Node for the Node option, on your trusted network. Do not turn off the firewall. For a trusted Wi-Fi network marked **Private**, an administrator can add a rule limited to the local subnet and the Docker port:

```powershell
New-NetFirewallRule -Name 'TourStudio-WiFi-8080' -DisplayName 'Tour Studio Wi-Fi 8080' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8080 -Profile Private -RemoteAddress LocalSubnet
```

Use the selected port instead of `8080` for other modes. If you added that rule, remove it when no longer needed with `Remove-NetFirewallRule -Name 'TourStudio-WiFi-8080'`. A Private-profile rule does not apply while Windows classifies the Wi-Fi as Public. No router port forwarding is needed for sharing on the same Wi-Fi.

## Documentation and checks

- [Authoring, storage, export and maintenance instructions](helloleads-demo/README.md)
- [Standalone six-step sample](helloleads-demo/HelloLeads-Full-Tour.html)
- [Actual admin-UI download used for offline verification](helloleads-demo/HelloLeads-Admin-Export.html)
- [Six-step animation video](helloleads-demo/HelloLeads-Animation.mp4)
- [Standalone animation player](helloleads-demo/HelloLeads-Animation.html)
- [Animation with click details and Resume](helloleads-demo/HelloLeads-Animation-Details.html)
- [Video with timed click details](helloleads-demo/HelloLeads-Animation-Details.mp4)

The UI-download example contains an added Search results branch and literal HTML-like text to demonstrate safe plain-text rendering. Start a fresh editable six-step tour using **Edit sample tour**.

```powershell
npm test
npm run build
node helloleads-demo/build-standalone.mjs
node helloleads-demo/check-browser.mjs http://127.0.0.1:5174/
node helloleads-demo/check-admin.mjs http://127.0.0.1:5174/
node helloleads-demo/check-text-and-position.mjs http://127.0.0.1:5174/
node helloleads-demo/check-image-tools.mjs http://127.0.0.1:5174/
node helloleads-demo/check-animation.mjs http://127.0.0.1:5174/
node helloleads-demo/check-animation-popups.mjs http://127.0.0.1:5174/
node helloleads-demo/check-animation-appearance.mjs http://127.0.0.1:5174/
node helloleads-demo/check-animation-transitions.mjs http://127.0.0.1:5174/
```

To check the production build, run `npm run preview`, then repeat both browser checks with `http://127.0.0.1:5175/`.

Browser checks use the installed Microsoft Edge. Screenshots and temporary verification files are written to the ignored `test-results/` directory. The admin check writes the exact UI download to `helloleads-demo/HelloLeads-Admin-Export.html`, copies it alone into `test-results/offline-only/`, and plays that copy with the network disabled.

To verify the actual Wi-Fi HTTP path, run `node helloleads-demo/check-lan.mjs http://YOUR-WIFI-IP:8080/`. This check uses a fresh browser profile and covers draft creation without `crypto.randomUUID`, uploads, persistence, animation scenes, offline HTML downloads, and separate draft libraries. It expects a plain HTTP LAN address, rather than localhost or HTTPS.

# HelloLeads Tour Studio

Screenshot-tour authoring and offline HTML playback, implemented from the supplied admin-panel plan.

This workspace began empty. The existing HelloLeads demo, its four original screenshots, public viewer, and live-tour tools were copied from the local `REA/click-up-clone/helloleads-demo` project. All implementation changes are contained here.

```powershell
npm ci
npm run dev:helloleads
```

Open [Tour Studio](http://127.0.0.1:5174/admin.html) or the [public sample](http://127.0.0.1:5174/).

## Run with Docker

Install Docker Desktop with Linux containers and Docker Compose enabled. From this directory, run:

```powershell
docker compose up -d --build --wait
```

Open [Tour Studio in Docker](http://127.0.0.1:8080/admin.html) or the [public sample in Docker](http://127.0.0.1:8080/). The port is bound to this computer's loopback interface in [compose.yaml](compose.yaml).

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

Drafts and uploaded screenshots remain in this browser's IndexedDB, so no Docker volume or database service is required. Browser storage is separate for each hostname, port, and browser profile: the Docker URL will have a different draft library from the development URL. Use the same URL to return to existing drafts, and download exports before clearing browser data. Stopping or rebuilding the container does not clear browser drafts. Video encoding requires localhost or HTTPS; if deploying beyond this computer, serve the editor through HTTPS.

To use Docker without Compose:

```powershell
docker build -t helloleads-tour-studio:local .
docker run -d --name helloleads-tour-studio -p 127.0.0.1:8080:8080 helloleads-tour-studio:local
docker stop helloleads-tour-studio
docker rm helloleads-tour-studio
```

## Documentation and checks

- [Authoring, storage, export and maintenance instructions](helloleads-demo/README.md)
- [Standalone six-step sample](helloleads-demo/HelloLeads-Full-Tour.html)
- [Actual admin-UI download used for offline verification](helloleads-demo/HelloLeads-Admin-Export.html)
- [Six-step animation video](helloleads-demo/HelloLeads-Animation.mp4)
- [Standalone animation player](helloleads-demo/HelloLeads-Animation.html)
- [Animation with click details and Resume](helloleads-demo/HelloLeads-Animation-Details.html)
- [Video with timed click details](helloleads-demo/HelloLeads-Animation-Details.mp4)

The UI-download example contains an added Search results branch and literal HTML-like text to demonstrate safe plain-text rendering. Start a fresh editable six-step tour using **Edit HelloLeads sample**.

```powershell
npm test
npm run build:helloleads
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

# WeekToDo Next

A simple, free weekly planner that helps you organize your tasks and stay focused on what matters.

[**Download the latest version**](https://github.com/Museman01/weektodo-next/releases/latest)

## Features

- Plan your week with daily tasks and recurring reminders.
- Organize your to-dos in custom lists.
- Add, search, and reschedule tasks quickly.
- Sync tasks across your devices using your own server, or keep them on a single device.
- Make the planner your own with themes, typography, and light or dark mode.
- Enjoy a comfortable experience on desktop and mobile, even offline.

## Get started

Download the latest release, extract the web package, and follow the included startup instructions.

## Self-host on a server

WeekToDo Next is a static web app. You can host it on a small Linux server without Node.js, a database, or a separate application backend.

### 1. Download the web package

On your server, install `curl` and `unzip`, then download and verify the web package from [Releases](https://github.com/Museman01/weektodo-next/releases/latest). Change `VERSION` to the version you want to run.

```sh
VERSION=v2.6.2
PACKAGE="weektodo-next-${VERSION}-web.zip"
BASE="https://github.com/Museman01/weektodo-next/releases/download/${VERSION}"

mkdir -p ~/weektodo-next
cd ~/weektodo-next
curl -fLO "$BASE/$PACKAGE"
curl -fLO "$BASE/$PACKAGE.sha256"
sha256sum -c "$PACKAGE.sha256" && unzip -q "$PACKAGE" -d "$VERSION"
```

### 2. Choose a hosting method

**Option A — Docker**

With [Docker](https://docs.docker.com/engine/install/) installed, run the web package in an Nginx container:

```sh
docker run -d \
  --name weektodo-next \
  --restart unless-stopped \
  -p 127.0.0.1:8080:80 \
  --mount "type=bind,source=$PWD/$VERSION,target=/usr/share/nginx/html,readonly" \
  nginx:alpine
```

The app is now available on the server at `http://127.0.0.1:8080`. Point your HTTPS reverse proxy to that address. For example, with [Caddy](https://caddyserver.com/docs/quick-starts/reverse-proxy):

```caddyfile
tasks.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

**Option B — Existing web server (no Docker)**

If you already use Nginx, Caddy, or Apache, copy the extracted files to a web root:

```sh
sudo mkdir -p "/srv/weektodo-next/$VERSION"
sudo cp -a "$VERSION/." "/srv/weektodo-next/$VERSION/"
```

For example, a [Caddy](https://caddyserver.com/docs/quick-starts/static-files) site configuration:

```caddyfile
tasks.example.com {
    root * /srv/weektodo-next/v2.6.2
    encode gzip
    file_server
}
```

For either option, replace `tasks.example.com` with your own domain, point its DNS records at your server, and enable HTTPS. Use the root of a dedicated domain or subdomain, not a folder such as `/tasks/`. If using Caddy as a system service, add the corresponding block to `/etc/caddy/Caddyfile`, then run `sudo systemctl reload caddy`. Caddy can handle certificates automatically when ports 80 and 443 are reachable. Open your domain in a browser to start planning; HTTPS also enables installation and offline use in supported browsers.

### Updates and data

- Before updating, export a backup from **Settings → Data**. Download and verify the new release in a new directory, then recreate the Docker container with the new directory mounted or point your web server to it. Keep the same website address. If the previous version still appears, allow the update to finish downloading, close every tab and installed app window for the site, then reopen it online. Do not clear site data.
- Tasks and preferences are saved in each browser by default, not on the hosting server. To sync tasks across devices, connect your own [WebDAV server](WEBDAV.md) in Settings. Export and restore a backup when moving to another domain.

## Credits

Based on [WeekToDo](https://github.com/manuelernestog/weektodo), originally created by Manuel Ernesto García and its contributors.

Licensed under the [GNU General Public License v3.0](LICENSE). [Font credits and licenses](public/fonts/Planner-Font-Credits.txt).

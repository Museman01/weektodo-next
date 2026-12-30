# WeekToDo Next

A free weekly planner for the things you want to get done.

[**Download WeekToDo Next**](https://github.com/Museman01/weektodo-next/releases/latest) · [What's new](changelog.md)

## Make your week your own

- See your plans for the day or the entire week at a glance.
- Create lists, add subtasks and notes, and schedule repeating tasks.
- Find tasks quickly, change their dates, and check them off.
- Choose Classic or Modern, including Liquid Glass, and personalize colors, fonts, and light or dark mode.
- Use the same planner on a phone, tablet, or computer, with offline access.
- Keep your tasks on your device or sync them using your own [WebDAV server](WEBDAV.md).

## Get started

Download the latest web package and extract it completely. Install [Python 3](https://www.python.org/downloads/) if needed. Open a terminal in the extracted folder and run:

```sh
# Windows
py -m http.server 8080 --bind 127.0.0.1

# macOS or Linux
python3 -m http.server 8080 --bind 127.0.0.1
```

Run only the command for your operating system. Open [http://127.0.0.1:8080](http://127.0.0.1:8080) in your browser. If you've used WeekToDo Next before, keep the same browser and address to retain existing tasks.

## Host it on your own server

You can also host WeekToDo Next on a small server and open it from your own domain. No separate database is required.

### 1. Download and extract

Install `curl` and `unzip` on your Linux server. Replace the version below with the version you want to use.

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

### 2. Choose how to host

**With Docker**

Install [Docker](https://docs.docker.com/engine/install/) and run:

```sh
docker run -d \
  --name weektodo-next \
  --restart unless-stopped \
  -p 127.0.0.1:8080:80 \
  --mount "type=bind,source=$PWD/$VERSION,target=/usr/share/nginx/html,readonly" \
  nginx:alpine
```

Point your HTTPS web server to `127.0.0.1:8080`. For example, with [Caddy](https://caddyserver.com/docs/quick-starts/reverse-proxy):

```caddyfile
tasks.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

**Without Docker**

If you already have a web server, copy the extracted files into its website directory:

```sh
sudo mkdir -p "/srv/weektodo-next/$VERSION"
sudo cp -a "$VERSION/." "/srv/weektodo-next/$VERSION/"
```

Example using [Caddy](https://caddyserver.com/docs/quick-starts/static-files):

```caddyfile
tasks.example.com {
    root * /srv/weektodo-next/v2.6.2
    encode gzip
    file_server
}
```

### 3. Open your planner

Replace `tasks.example.com` with your own domain and point it to your server. Use a dedicated domain or subdomain rather than a folder such as `/tasks/`. Enable HTTPS for secure access, installation, and offline use.

If you use Caddy as a system service, save the configuration in `/etc/caddy/Caddyfile` and run `sudo systemctl reload caddy`. Ports 80 and 443 must be reachable for automatic certificates.

### Keep your tasks when updating

Export a backup in **Settings → Data** before updating. Download and extract the new version into a separate folder; update the Docker container or website to use that folder. Keep your website address unchanged. If the old version still appears, let the update download, close all windows for the planner, and reopen it while online. Do not clear browser data.

Tasks and personal preferences stay in your browser by default, even when the website is hosted on a server. To access the same tasks from different devices, set up [WebDAV sync](WEBDAV.md). Export and restore a backup before changing your website address or browser.

## Credits

Based on [WeekToDo](https://github.com/manuelernestog/weektodo), originally created by Manuel Ernesto García and its contributors.

[GNU General Public License v3.0](LICENSE) · [Font credits and licenses](public/fonts/Planner-Font-Credits.txt)

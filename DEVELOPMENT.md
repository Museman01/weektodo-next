# Build WeekToDo from source

The web build uses Vue CLI, Yarn Classic, and the versions recorded in `yarn.lock`.

## Build and serve the web app

With Node.js 24 and Yarn 1.22.22 available:

```sh
corepack yarn@1.22.22 install --frozen-lockfile --ignore-scripts --ignore-engines
NODE_OPTIONS=--openssl-legacy-provider corepack yarn@1.22.22 build:web
cd dist
python3 -m http.server 8765 --bind 127.0.0.1
```

On Windows PowerShell, set `$env:NODE_OPTIONS = "--openssl-legacy-provider"` before the build and remove it afterward with `Remove-Item Env:NODE_OPTIONS`. Use `py -m http.server 8765 --bind 127.0.0.1` to serve. Open `http://127.0.0.1:8765/`.

## Tests and color palettes

```sh
npm --prefix tests ci
npm test
npm --prefix tools/material ci
npm --prefix tools/material run generate
```

Color generation uses [Material Color Utilities](https://github.com/material-foundation/material-color-utilities). The generated color values are bundled locally; the app doesn't need to fetch palettes from Google.

### Desktop calendar sizing and batch moves

The calendar fits up to seven consecutive dates when automatic columns are enabled. It keeps the same starting date and moves the window one day with the visible Previous day and Next day buttons. Automatic sizing uses the available calendar width, including any space taken by a side panel; each automatic column stays within a roughly 200–260 px range at 100% zoom. Appearance settings allow switching back to a manual limit. An older non-default column limit stays manual; older default five-column layouts switch to automatic sizing.

On desktop, open a date heading's actions and choose **Select tasks** to show the rescheduling controls. The date picker receives focus; Escape or Cancel closes the controls and returns focus to the date heading's actions. The phone Week view keeps its existing entry point.

### WebDAV sync regression tests

`npm test` exercises two isolated synthetic IndexedDB profiles and a conditional-write server model. To verify the actual web settings and request flow, build and serve the app as above, then run `PREVIEW_URL=http://127.0.0.1:8765/ CHROMIUM_PATH=/path/to/chromium node tests/webdavSync.browser.cjs` with Playwright available. This test uses an intercepted synthetic server, never a real WebDAV account.

For the existing test-domain preview, build with `WEEKTODO_PUBLIC_PATH=/webdav-auto-preview/ VUE_APP_WEBDAV_PREVIEW=1`. Its localStorage and IndexedDB are separate from other WeekToDo pages on the same origin. Use the same subpath in the local test URL; the browser test recognizes this isolated profile.

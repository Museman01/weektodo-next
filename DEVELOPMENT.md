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

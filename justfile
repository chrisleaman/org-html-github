set windows-shell := ['pwsh.exe', '-NoLogo', '-NoProfile', '-Command']

# Each recipe line is one plain command, so that it runs the same in
# PowerShell on Windows and in sh on Linux. Anything longer is a script in
# scripts/.

[private]
default:
    @just --list

# Install the packages, build the Emacs image and pull the browser image
setup:
    pnpm install --frozen-lockfile
    node scripts/images.mjs

# Build dist/github.css and dist/github.js, and check the size budget
build:
    node scripts/build.mjs

# Rebuild dist/ on every change under src/
watch:
    node scripts/build.mjs --watch

# Export every sample page to out/samples/ in the pinned Emacs image
export:
    node scripts/export.mjs

# Build, export, and copy the pages with the built theme to out/local/, to open in any browser
local-pages: build export
    node scripts/local-pages.mjs

# Build the live demo in out/demo/, from this checkout's sample pages or those of release tag
demo tag='':
    node scripts/demo.mjs {{ if tag == '' { '' } else if tag =~ '^v[0-9]+\.[0-9]+\.[0-9]+$' { '--release ' + tag } else { error(tag + ' is not a release tag, such as v1.0.0') } }}

# Build, export, and run every test in the pinned browser image
test: build export
    node scripts/test.mjs

# Build, export, and rewrite the screenshot baselines that differ
test-update-screenshots: build export
    node scripts/test.mjs --update-snapshots

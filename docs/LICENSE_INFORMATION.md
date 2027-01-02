# License Information — Drag Knife Calculator 1.6.0

This document lists the licenses for the Drag Knife Calculator application, its bundled runtime libraries, and the packages in `package-lock.json`. The machine-readable Software Bill of Materials is in `sbom.cdx.json` (CycloneDX 1.5).

## Application license

- **Drag Knife Calculator 1.6.0** — MIT License. See [LICENSE](../LICENSE) for the full text.
- Author: Markus Witte

## Runtime / bundled libraries

| Component | Version | License | Use / location |
| --- | --- | --- | --- |
| Paper.js | 0.12.17 | MIT | SVG import, geometry processing, toolpath and G-code generation — `src/renderer/vendor/paper-full.js` |
| Three.js | 0.153.0 (r153) | MIT | 3D cut simulator rendering — `src/renderer/vendor/three.min.js`; license text in `src/renderer/vendor/THREE-LICENSE.txt` |
| Electron | 45.8.3 | MIT | Desktop runtime (Chromium 156.0.8078.159, Node.js 24.24.0, V8 15.6.75.113-electron.c7ba4130c1049e77) — full Chromium/third-party notices in the Electron distribution at `node_modules/electron/dist/LICENSES.chromium.html` |
| Chromium (bundled by Electron) | 156.0.8078.159 | BSD-3-Clause plus third-party licenses | Included in Electron; see Electron's `LICENSES.chromium.html` |
| Node.js (bundled by Electron) | 24.24.0 | MIT and third-party licenses | Included in Electron |
| V8 (bundled by Electron) | 15.6.75.113-electron.c7ba4130c1049e77 | BSD-3-Clause and third-party licenses | Included in Electron |

## Build and development dependencies

The following packages are listed in `package-lock.json` and are installed for development and building the Windows installer. They are not embedded as separate application libraries in the packaged app, except where Electron packages its own runtime. The same list (with dependency relationships, hashes and registry URLs) is in `sbom.cdx.json`.

### License summary

| License | Package count |
| --- | ---: |
| MIT | 205 |
| ISC | 26 |
| BSD-3-Clause | 9 |
| BlueOak-1.0.0 | 7 |
| Apache-2.0 | 6 |
| BSD-2-Clause | 5 |
| (MIT OR CC0-1.0) | 1 |
| (WTFPL OR MIT) | 1 |
| 0BSD | 1 |
| Python-2.0 | 1 |
| WTFPL | 1 |
| WTFPL OR ISC | 1 |

Total locked packages (including Electron): **264**.

### All locked packages

| Package | Version | License | Scope |
| --- | --- | --- | --- |
| @electron-internal/extract-zip | 1.0.11 | MIT | Build-time |
| @electron/asar | 3.4.1 | MIT | Build-time |
| @electron/fuses | 1.8.0 | MIT | Build-time |
| @electron/get | 3.1.0 | MIT | Build-time |
| @electron/get | 5.1.1 | MIT | Build-time |
| @electron/notarize | 2.5.0 | MIT | Build-time |
| @electron/osx-sign | 1.3.3 | BSD-2-Clause | Build-time |
| @electron/rebuild | 4.2.1 | MIT | Build-time |
| @electron/universal | 2.0.3 | MIT | Build-time |
| @electron/windows-sign | 1.2.2 | BSD-2-Clause | Build-time |
| @isaacs/nonrecursive-glob-match | 1.1.15 | BlueOak-1.0.0 | Build-time |
| @malept/cross-spawn-promise | 2.0.0 | Apache-2.0 | Build-time |
| @malept/flatpak-bundler | 0.4.0 | MIT | Build-time |
| @noble/hashes | 1.8.0 | MIT | Build-time |
| @noble/hashes | 1.8.2 | MIT | Build-time |
| @peculiar/asn1-schema | 2.11.1 | MIT | Build-time |
| @peculiar/json-schema | 1.1.12 | MIT | Build-time |
| @peculiar/utils | 2.0.3 | MIT | Build-time |
| @peculiar/webcrypto | 1.7.2 | MIT | Build-time |
| @sindresorhus/is | 4.6.0 | MIT | Build-time |
| @szmarczak/http-timer | 4.0.6 | MIT | Build-time |
| @types/cacheable-request | 6.0.3 | MIT | Build-time |
| @types/debug | 4.1.13 | MIT | Build-time |
| @types/fs-extra | 9.0.13 | MIT | Build-time |
| @types/http-cache-semantics | 4.2.0 | MIT | Build-time |
| @types/keyv | 3.1.4 | MIT | Build-time |
| @types/ms | 2.1.0 | MIT | Build-time |
| @types/node | 24.19.5 | MIT | Build-time |
| @types/responselike | 1.0.3 | MIT | Build-time |
| @xmldom/xmldom | 0.8.15 | MIT | Build-time |
| abbrev | 4.0.0 | ISC | Build-time |
| agent-base | 7.1.4 | MIT | Build-time |
| ajv | 8.21.0 | MIT | Build-time |
| ansi-regex | 5.0.1 | MIT | Build-time |
| ansi-styles | 4.3.0 | MIT | Build-time |
| app-builder-lib | 26.18.1 | MIT | Build-time |
| argparse | 2.0.1 | Python-2.0 | Build-time |
| asn1js | 3.1.0 | BSD-3-Clause | Build-time |
| async | 3.2.6 | MIT | Build-time |
| async-exit-hook | 2.0.1 | MIT | Build-time |
| async-function | 1.0.0 | MIT | Build-time |
| async-generator-function | 1.0.0 | MIT | Build-time |
| asynckit | 0.4.0 | MIT | Build-time |
| at-least-node | 1.0.0 | ISC | Build-time |
| aws4 | 1.13.2 | MIT | Build-time |
| balanced-match | 4.0.4 | MIT | Build-time |
| base64-js | 1.5.1 | MIT | Build-time |
| bluebird | 3.7.2 | MIT | Build-time |
| boolean | 3.2.0 | MIT | Build-time |
| brace-expansion | 5.1.6 | MIT | Build-time |
| buffer-from | 1.1.2 | MIT | Build-time |
| builder-util | 26.18.1 | MIT | Build-time |
| builder-util-runtime | 9.7.1 | MIT | Build-time |
| bytestreamjs | 2.0.1 | BSD-3-Clause | Build-time |
| cacheable-lookup | 5.0.4 | MIT | Build-time |
| cacheable-request | 7.0.4 | MIT | Build-time |
| call-bind-apply-helpers | 1.0.2 | MIT | Build-time |
| chalk | 4.1.2 | MIT | Build-time |
| chromium-pickle-js | 0.2.0 | MIT | Build-time |
| ci-info | 4.3.1 | MIT | Build-time |
| ci-info | 4.5.0 | MIT | Build-time |
| cliui | 8.0.1 | ISC | Build-time |
| clone-response | 1.0.3 | MIT | Build-time |
| color-convert | 2.0.1 | MIT | Build-time |
| color-name | 1.1.4 | MIT | Build-time |
| combined-stream | 1.0.8 | MIT | Build-time |
| commander | 5.1.0 | MIT | Build-time |
| commander | 9.5.0 | MIT | Build-time |
| compare-version | 0.1.2 | MIT | Build-time |
| core-util-is | 1.0.3 | MIT | Build-time |
| cross-dirname | 0.1.0 | MIT | Build-time |
| cross-spawn | 7.1.2 | MIT | Build-time |
| debug | 4.4.3 | MIT | Build-time |
| decompress-response | 6.0.0 | MIT | Build-time |
| defer-to-connect | 2.0.1 | MIT | Build-time |
| define-data-property | 1.1.4 | MIT | Build-time |
| define-properties | 1.2.1 | MIT | Build-time |
| delayed-stream | 1.0.0 | MIT | Build-time |
| detect-node | 2.1.0 | MIT | Build-time |
| dir-compare | 4.2.0 | MIT | Build-time |
| dmg-builder | 26.18.1 | MIT | Build-time |
| dotenv | 16.6.1 | BSD-2-Clause | Build-time |
| dotenv-expand | 11.0.7 | BSD-2-Clause | Build-time |
| dunder-proto | 1.0.1 | MIT | Build-time |
| duplexer2 | 0.1.4 | BSD-3-Clause | Build-time |
| ejs | 3.1.10 | Apache-2.0 | Build-time |
| electron | 45.8.3 | MIT | Runtime / build |
| electron-builder | 26.18.1 | MIT | Build-time |
| electron-builder-squirrel-windows | 26.18.1 | MIT | Build-time |
| electron-publish | 26.18.1 | MIT | Build-time |
| electron-winstaller | 5.4.0 | MIT | Build-time |
| emoji-regex | 8.0.0 | MIT | Build-time |
| end-of-stream | 1.4.5 | MIT | Build-time |
| env-paths | 2.2.1 | MIT | Build-time |
| env-paths | 2.2.1 | MIT | Build-time |
| env-paths | 3.0.0 | MIT | Build-time |
| err-code | 2.0.3 | MIT | Build-time |
| es-define-property | 1.0.1 | MIT | Build-time |
| es-errors | 1.3.0 | MIT | Build-time |
| es-object-atoms | 1.1.2 | MIT | Build-time |
| es-set-tostringtag | 2.1.0 | MIT | Build-time |
| es6-error | 4.1.1 | MIT | Build-time |
| escalade | 3.2.0 | MIT | Build-time |
| escape-string-regexp | 4.0.0 | MIT | Build-time |
| exponential-backoff | 3.1.3 | Apache-2.0 | Build-time |
| fast-deep-equal | 3.1.5 | MIT | Build-time |
| fast-uri | 3.1.9 | BSD-3-Clause | Build-time |
| fdir | 6.5.0 | MIT | Build-time |
| filelist | 1.0.6 | Apache-2.0 | Build-time |
| form-data | 4.0.7 | MIT | Build-time |
| fs-extra | 10.1.0 | MIT | Build-time |
| fs-extra | 11.3.1 | MIT | Build-time |
| fs-extra | 11.4.1 | MIT | Build-time |
| fs-extra | 11.4.1 | MIT | Build-time |
| fs-extra | 7.0.1 | MIT | Build-time |
| fs-extra | 8.1.0 | MIT | Build-time |
| fs-extra | 9.1.0 | MIT | Build-time |
| fs-extra | 9.1.0 | MIT | Build-time |
| fs-extra | 9.1.0 | MIT | Build-time |
| fs.realpath | 1.0.0 | ISC | Build-time |
| function-bind | 1.1.2 | MIT | Build-time |
| generator-function | 2.0.1 | MIT | Build-time |
| get-caller-file | 2.0.5 | ISC | Build-time |
| get-intrinsic | 1.3.2 | MIT | Build-time |
| get-proto | 1.0.1 | MIT | Build-time |
| get-stream | 5.2.0 | MIT | Build-time |
| glob | 7.2.3 | ISC | Build-time |
| global-agent | 3.0.0 | BSD-3-Clause | Build-time |
| globalthis | 1.0.4 | MIT | Build-time |
| gopd | 1.2.0 | MIT | Build-time |
| got | 11.8.6 | MIT | Build-time |
| graceful-fs | 4.2.12 | BlueOak-1.0.0 | Build-time |
| has-flag | 4.0.0 | MIT | Build-time |
| has-property-descriptors | 1.0.2 | MIT | Build-time |
| has-symbols | 1.1.0 | MIT | Build-time |
| has-tostringtag | 1.0.2 | MIT | Build-time |
| hasown | 2.0.4 | MIT | Build-time |
| hosted-git-info | 4.1.0 | ISC | Build-time |
| http-cache-semantics | 4.3.0 | BSD-2-Clause | Build-time |
| http-proxy-agent | 7.0.2 | MIT | Build-time |
| http2-wrapper | 1.0.3 | MIT | Build-time |
| https-proxy-agent | 7.0.7 | MIT | Build-time |
| inflight | 1.0.6 | ISC | Build-time |
| inherits | 2.0.4 | ISC | Build-time |
| is-fullwidth-code-point | 3.0.0 | MIT | Build-time |
| isarray | 1.0.0 | MIT | Build-time |
| isbinaryfile | 4.0.10 | MIT | Build-time |
| isbinaryfile | 5.0.7 | MIT | Build-time |
| isexe | 2.0.0 | ISC | Build-time |
| isexe | 3.1.5 | BlueOak-1.0.0 | Build-time |
| isexe | 4.0.0 | BlueOak-1.0.0 | Build-time |
| jake | 10.9.4 | Apache-2.0 | Build-time |
| jiti | 2.7.0 | MIT | Build-time |
| js-yaml | 4.3.3 | MIT | Build-time |
| json-buffer | 3.0.1 | MIT | Build-time |
| json-schema-traverse | 1.1.0 | MIT | Build-time |
| json-stringify-safe | 5.0.1 | ISC | Build-time |
| json5 | 2.2.3 | MIT | Build-time |
| jsonfile | 4.0.0 | MIT | Build-time |
| jsonfile | 4.0.0 | MIT | Build-time |
| jsonfile | 6.2.1 | MIT | Build-time |
| keyv | 4.5.4 | MIT | Build-time |
| lazy-val | 1.0.5 | MIT | Build-time |
| lodash | 4.18.1 | MIT | Build-time |
| lowercase-keys | 2.0.0 | MIT | Build-time |
| lru-cache | 6.0.0 | ISC | Build-time |
| matcher | 3.0.0 | MIT | Build-time |
| math-intrinsics | 1.1.0 | MIT | Build-time |
| mime | 2.6.0 | MIT | Build-time |
| mime-db | 1.52.0 | MIT | Build-time |
| mime-types | 2.1.35 | MIT | Build-time |
| mimic-response | 1.0.1 | MIT | Build-time |
| mimic-response | 3.1.0 | MIT | Build-time |
| minimatch | 11.0.33 | BlueOak-1.0.0 | Build-time |
| minimist | 1.2.8 | MIT | Build-time |
| mkdirp | 0.5.6 | MIT | Build-time |
| ms | 2.1.3 | MIT | Build-time |
| node-abi | 4.45.0 | MIT | Build-time |
| node-api-version | 0.2.1 | MIT | Build-time |
| node-gyp | 12.4.0 | MIT | Build-time |
| node-int64 | 0.4.0 | MIT | Build-time |
| nopt | 9.0.0 | ISC | Build-time |
| normalize-url | 6.1.0 | MIT | Build-time |
| object-keys | 1.1.1 | MIT | Build-time |
| once | 1.4.0 | ISC | Build-time |
| p-cancelable | 2.1.1 | MIT | Build-time |
| p-limit | 3.1.0 | MIT | Build-time |
| path-is-absolute | 1.0.1 | MIT | Build-time |
| path-key | 3.1.1 | MIT | Build-time |
| pe-library | 0.4.1 | MIT | Build-time |
| picocolors | 1.1.1 | ISC | Build-time |
| picomatch | 4.0.7 | MIT | Build-time |
| pkijs | 3.4.3 | BSD-3-Clause | Build-time |
| plist | 3.1.0 | MIT | Build-time |
| postject | 1.0.0-alpha.6 | MIT | Build-time |
| proc-log | 6.1.0 | ISC | Build-time |
| process-nextick-args | 2.0.1 | MIT | Build-time |
| progress | 2.0.3 | MIT | Build-time |
| promise-retry | 2.0.1 | MIT | Build-time |
| proper-lockfile | 4.1.2 | MIT | Build-time |
| pump | 3.0.4 | MIT | Build-time |
| pvtsutils | 1.3.6 | MIT | Build-time |
| pvutils | 1.2.0 | MIT | Build-time |
| quick-lru | 5.1.1 | MIT | Build-time |
| read-binary-file-arch | 1.0.6 | MIT | Build-time |
| readable-stream | 2.3.8 | MIT | Build-time |
| require-directory | 2.1.1 | MIT | Build-time |
| require-from-string | 2.0.2 | MIT | Build-time |
| resedit | 1.7.2 | MIT | Build-time |
| resolve-alpn | 1.2.1 | MIT | Build-time |
| responselike | 2.0.1 | MIT | Build-time |
| retry | 0.12.0 | MIT | Build-time |
| rimraf | 2.6.3 | ISC | Build-time |
| roarr | 2.15.4 | BSD-3-Clause | Build-time |
| safe-buffer | 5.1.2 | MIT | Build-time |
| sanitize-filename | 1.6.5 | WTFPL OR ISC | Build-time |
| sax | 1.8.1 | BlueOak-1.0.0 | Build-time |
| semver | 7.8.6 | ISC | Build-time |
| semver-compare | 1.0.0 | MIT | Build-time |
| serialize-error | 7.0.1 | MIT | Build-time |
| shebang-command | 2.0.0 | MIT | Build-time |
| shebang-regex | 3.0.0 | MIT | Build-time |
| signal-exit | 3.0.7 | ISC | Build-time |
| simple-update-notifier | 2.0.0 | MIT | Build-time |
| source-map | 0.6.1 | BSD-3-Clause | Build-time |
| source-map-support | 0.5.21 | MIT | Build-time |
| sprintf-js | 1.1.3 | BSD-3-Clause | Build-time |
| stat-mode | 1.0.0 | MIT | Build-time |
| string-width | 4.2.3 | MIT | Build-time |
| string_decoder | 1.1.1 | MIT | Build-time |
| strip-ansi | 6.0.1 | MIT | Build-time |
| sumchecker | 3.0.1 | Apache-2.0 | Build-time |
| supports-color | 7.2.0 | MIT | Build-time |
| tar | 8.2.4 | BlueOak-1.0.0 | Build-time |
| temp | 0.9.4 | MIT | Build-time |
| temp-file | 3.4.0 | MIT | Build-time |
| tiny-async-pool | 1.3.0 | MIT | Build-time |
| tinyglobby | 0.2.17 | MIT | Build-time |
| tmp | 0.2.7 | MIT | Build-time |
| tmp-promise | 3.0.3 | MIT | Build-time |
| truncate-utf8-bytes | 1.0.2 | WTFPL | Build-time |
| tslib | 2.9.1 | 0BSD | Build-time |
| type-fest | 0.13.1 | (MIT OR CC0-1.0) | Build-time |
| undici | 6.29.2 | MIT | Build-time |
| undici | 7.30.5 | MIT | Build-time |
| undici-types | 7.24.6 | MIT | Build-time |
| universalify | 0.1.2 | MIT | Build-time |
| universalify | 0.1.2 | MIT | Build-time |
| universalify | 2.0.1 | MIT | Build-time |
| unzipper | 0.12.5 | MIT | Build-time |
| utf8-byte-length | 1.0.5 | (WTFPL OR MIT) | Build-time |
| util-deprecate | 1.0.2 | MIT | Build-time |
| webcrypto-core | 1.9.2 | MIT | Build-time |
| which | 2.0.2 | ISC | Build-time |
| which | 5.0.0 | ISC | Build-time |
| which | 6.0.1 | ISC | Build-time |
| wrap-ansi | 7.0.0 | MIT | Build-time |
| wrappy | 1.0.2 | ISC | Build-time |
| xmlbuilder | 15.1.1 | MIT | Build-time |
| y18n | 5.0.8 | ISC | Build-time |
| yallist | 4.0.0 | ISC | Build-time |
| yargs | 17.7.3 | MIT | Build-time |
| yargs-parser | 21.1.1 | ISC | Build-time |
| yocto-queue | 0.1.0 | MIT | Build-time |

## Notes

- The application's own source is MIT licensed; the Electron application packs Paper.js, Three.js and Electron notices into the build.
- Electron's Chromium distribution includes a large number of third-party components. The authoritative notices for that runtime are shipped in `LICENSES.chromium.html` with Electron and should be retained when redistributing the installer.
- No GPL, AGPL or LGPL licenses were found in the locked npm dependency set at the time this document was generated. Re-run the SBOM generation after dependency updates.
- License texts for individual npm packages are present in their installed package directories under `node_modules`.

_Generated for version 1.6.0 on 2027-01-02T12:21:41.131Z._

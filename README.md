# Vision X distribution

Official binary distribution of proprietary employza Vision X. No open-source license is granted for Vision X. Third-party components retain their respective licenses.

Install with `npm install -g @employza/vision-x`, sign in with `vision-x login`, then start `vision-x`. An active Vision X plan is required to run paid tasks. Product: https://employza.pl/vision-x

Native packages support macOS, Linux and Windows on x64 and ARM64. Linux isolated workspace checks require bubblewrap and functioning user namespaces; host policy may require administrator setup. On Windows, run `vision-x doctor` to verify AppContainer filesystem, null-device and network access. Host policies that prevent required isolation fail closed.

Desktop control additionally requires macOS Screen Recording/Accessibility permissions, an accessible Windows input desktop, or Linux X11 with xdotool and ImageMagick. Linux Wayland desktop control is not supported in this release. These desktop permissions are separate from ordinary terminal coding.

This repository contains reviewed binaries, npm packages, checksums, a Homebrew formula and release automation. It does not contain the private Rust client, backend or model orchestration source.

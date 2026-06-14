# Licensing

Copyright (c) 2026 Avenys. All rights reserved.

AV5LiveStudio is **proprietary** software, built for internal Avenys use. It is
not open source. No license is granted to copy, distribute, or modify this code
outside Avenys.

## Third-party components

This app depends on open-source libraries (Electron, React, Vite, Tailwind CSS,
and others) under their own permissive licenses. Those licenses apply to those
components only, not to this application's own source code.

## OBS Studio (separate process)

AV5LiveStudio controls OBS Studio over its websocket interface. OBS runs as a
**separate, unmodified application** that the operator installs themselves. This
app does not bundle, modify, link against, or include any OBS source code. The
two communicate only over a local websocket connection. This separation keeps
AV5LiveStudio's proprietary code independent of OBS's license.

## Cloud services

Script, voice, and avatar generation are provided by third-party cloud APIs.
Use of those services is governed by their respective terms; API keys are
supplied by the operator and stored in the macOS Keychain.

---
description: Design direction and active project preset
paths: ["apps/web/src/app/**", "apps/web/src/components/**"]
---
# Design Direction

Design preset: quiet

<!-- Replace "quiet" with the client preset: velocity | vice | quiet -->
<!-- Or copy the client's real tokens here: -->
<!-- Primary: #hex, Font: "Name", Scale: 1.250 -->

## Preset selection
The frontend-expert agent always loads the `design-system` skill when building UI.
Priority order: (1) preset named in the prompt → (2) `Design preset:` in this rule → (3) default `quiet` with a notice.

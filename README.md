# RelayBoard

Collaborative Kanban workspace with WebSocket updates, task tables and room analytics.

[Live demo](https://relayboard-1.ai.studio/) · [Portfolio](https://sezim-zhusupekova.ai.studio/) · [Browser test](tests/preview.test.mjs) · [CI](https://github.com/zhusupekova/relayboard-realtime/actions/workflows/verify.yml)

![RelayBoard — portfolio preview](docs/preview.webp)

## Walkthrough

Open two tabs in the same room and move a task. Compare the board, table and analytics views. The local server stores room snapshots in the ignored .data directory. Use sample data only. This demo has no production access control.

## Where to start

| Source | What to look for |
| --- | --- |
| [`server.ts`](server.ts) | Room endpoints, message dispatch and file persistence |
| [`src/hooks/useRealtimeBoard.ts`](src/hooks/useRealtimeBoard.ts) | Client connection, presence and task events |

## Run locally

Use Node.js 22.13+ and npm.

```sh
npm ci
npm run dev
```

## Verify

The smoke test opens the local app in Chrome at 1280 and 390 CSS pixels. It blocks external requests and checks the room API and board controls.

```sh
npm run typecheck
npm run build
npm test
```

---

Portfolio edition by [Sezim Zhusupekova](https://github.com/zhusupekova). Demo content and sample interactions only. Brand names belong to their respective owners.

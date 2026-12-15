# DTU SETU-ZERO

Live Portal: https://wumi.galacticgeeks.com
Author: Bhumik Aggarwal (B.Tech CSE, DTU)

## Stack & Architecture
- Backend: FastAPI + Redis Lua atomic scripts (REGISTER_LUA, DROP_LUA with ZPOPMIN waitlist auto-promote, WAITLIST_JOIN_LUA) + Redis Streams (registration_stream) + async SQLite WAL.
- Frontend: TypeScript + Vite editorial UI with non-cancelable DTU roll-number auth gate, interactive seat waffle matrices, live Redis Stream telemetry feed, .ics calendar export, single-page print slip, and 7 WCAG AA themes.

## Endpoints
- POST /api/login
- GET /api/courses
- POST /api/register
- POST /api/drop
- POST /api/waitlist & DELETE /api/waitlist
- GET /api/activity
- POST /api/reset

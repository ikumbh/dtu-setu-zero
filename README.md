<div align="center">

# DTU SETU-ZERO

**High-Concurrency Course Registration Engine for Delhi Technological University**

[![Live Portal](https://img.shields.io/badge/Live_Portal-wumi.galacticgeeks.com-6C50F6?style=for-the-badge)](https://wumi.galacticgeeks.com)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI_%2B_Python-009688?style=for-the-badge&logo=fastapi&logoColor=white)](#system-architecture)
[![Redis](https://img.shields.io/badge/Concurrency-Redis_Lua_%26_Streams-DC382D?style=for-the-badge&logo=redis&logoColor=white)](#atomic-concurrency-engine)
[![TypeScript](https://img.shields.io/badge/Frontend-TypeScript_%2B_Vite-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](#frontend-architecture)
[![SQLite WAL](https://img.shields.io/badge/Persistence-SQLite_WAL-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](#async-durable-persistence)

*Atomic Lua seat locking · FIFO waitlists with instant auto-promotion · Live Redis Stream telemetry*

</div>

---

## Overview

During university course registration windows, hundreds of students attempt to claim the final seats in high-demand electives simultaneously. Traditional read-modify-write SQL transactions are prone to **TOCTOU (Time-of-Check to Time-of-Use) race conditions**, which can lead to section overbooking, deadlock contention, or degraded response times under burst load.

**DTU SETU-ZERO** addresses race conditions by executing all seat validation, credit ceiling checks, timetable slot clash detection, and FIFO waitlist auto-promotions **atomically inside Redis Lua scripts**, while asynchronously persisting audit events to SQLite in Write-Ahead Logging (WAL) mode.

---

## System Architecture

```text
┌─────────────────────────────────────┐         HTTPS / REST          ┌──────────────────────────────────────────┐
│        TypeScript + Vite UI         │ ────────────────────────────► │         FastAPI (Async Python)           │
│                                     │                               │                                          │
│  • Hard Roll-Number Auth Wall       │ ◄──────────────────────────── │  • DTU Roll Regex Validation             │
│  • 18 Interactive Seat Waffle Grids │     JSON + Latency (ms)       │  • Redis Pipeline State Hydration        │
│  • Live Redis Stream Audit Feed     │                               │  • Atomic Lua Script Dispatcher          │
│  • .ics Calendar & 1-Page Print Slip│                               └────────────────────┬─────────────────────┘
└─────────────────────────────────────┘                                                    │
                                                                                           │ Single-Threaded
                                                                                           │ Atomic Evaluation
                                                                                           ▼
┌─────────────────────────────────────┐     Background XREAD Loop     ┌──────────────────────────────────────────┐
│      SQLite (aiosqlite WAL Mode)    │ ◄──────────────────────────── │           Redis In-Memory Core           │
│                                     │                               │                                          │
│  • Durable Registration Ledger      │                               │  • REGISTER_LUA  (DECR + HSET + XADD)    │
│  • Non-Blocking Async Commits       │                               │  • DROP_LUA      (ZPOPMIN Auto-Promote)  │
└─────────────────────────────────────┘                               │  • WAITLIST_LUA  (Timestamp ZADD Queue)  │
                                                                      │  • registration_stream (Audit Log)       │
                                                                      └──────────────────────────────────────────┘
```

---

## Atomic Concurrency Engine

Every state mutation runs inside an isolated Lua script evaluated single-threadedly by Redis, providing atomic execution without distributed lock timeouts (`dtu-setu-backend/main.py`):

| Lua Script | Redis Data Structures | Atomic Operations Enforced |
| :--- | :--- | :--- |
| **`REGISTER_LUA`** | `STRING` (`course_seats:{id}`)<br>`HASH` (`student_enrolled:{roll}`)<br>`STREAM` (`registration_stream`) | Verifies non-duplicate enrollment, checks mutually exclusive timetable slots (`Slots A–E`), enforces the **22-credit ceiling** (`16` core + `6` elective credits), decrements seat inventory (`DECR`), and logs `REGISTER` in one atomic step. |
| **`DROP_LUA`** | `HASH` (`student_enrolled:{roll}`)<br>`ZSET` (`waitlist:{id}`)<br>`STREAM` (`registration_stream`) | Releases the student's lock (`HDEL`), inspects `waitlist:{id}` via `ZPOPMIN`, validates the next waiting student's slot and credit eligibility, and **directly transfers the seat** (`AUTO_PROMOTE`) without exposing it to public contention. |
| **`WAITLIST_JOIN_LUA`** | `STRING` (`course_seats:{id}`)<br>`ZSET` (`waitlist:{id}`)<br>`STREAM` (`registration_stream`) | Rejects waitlist requests if seats are still open, enqueues the student with an exact Unix timestamp score (`ZADD`), and returns their real-time 1-indexed queue rank (`ZRANK`). |

---

## Async Durable Persistence

* **Non-Blocking DB Writer:** A background `asyncio` worker consumes `registration_stream` via `XREAD` and commits `REGISTER`, `AUTO_PROMOTE`, and `DROP` mutations to SQLite (`PRAGMA journal_mode=WAL`) off the critical HTTP request path.
* **Real-Time Audit Feed:** `GET /api/activity` queries `XREVRANGE registration_stream + -` and masks student roll numbers (`26/A02/***`) so live seat locks, drops, and waitlist promotions stream directly into the UI.

---

## Frontend Architecture

* **Non-Cancelable Authentication Gate:** Enforces DTU roll number format validation (`26/A02/031`, `2K26/CO/031`, etc.) and locks out the portal until valid credentials are verified.
* **Interactive Seat Unit Matrices:** Renders individual seat cells across 18 Open & Departmental electives (`Slots A–E`) alongside 6 pre-allotted compulsory core courses (`CO102`, `AM102`, `EC102`, `ME106`, `CS104`, `HU102`).
* **Smart Catalog Filtering:** Instant client-side filtering by timetable slot, department/open category, clash-free availability, open-only seats, and faculty/course search.
* **Student Exports:**
  * **`.ics` Calendar Export:** Generates recurring Spring 2026 iCalendar events (`RRULE:FREQ=WEEKLY`) for Apple Calendar and Google Calendar.
  * **Official Print Slip:** Dedicated `@media print` layout formatting the Student Pass, registered core + elective subjects, seat numbers, and credit totals onto a single A4 receipt.
* **7 WCAG 2.2 AA Themes:** Built on an editorial grid system with instant theme switching (*Lavender Press*, *Newsprint*, *Night Edition*, *Gazette Mono*, *Swiss Poster*, *Forest & Ochre*, and *Riso Pastel*).

---

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/login` | Validates DTU roll number format and issues a session pass |
| `GET` | `/api/courses?rollNumber={roll}` | Pipelines seat counts, waitlist depths, queue positions, and locked electives |
| `POST` | `/api/register` | Executes `REGISTER_LUA` to atomically claim an open seat |
| `POST` | `/api/drop` | Executes `DROP_LUA` to drop a course or auto-promote `#1` on the waitlist |
| `POST` | `/api/waitlist` | Executes `WAITLIST_JOIN_LUA` to join a full section's FIFO queue |
| `DELETE` | `/api/waitlist` | Removes a student from a course waitlist (`ZREM`) |
| `GET` | `/api/activity?limit=20` | Streams recent masked registration events from `registration_stream` |
| `POST` | `/api/reset` | Resets Redis seat pools, waitlists, streams, and SQLite state |

---

## Project Structure

```text
DTU SETU/
├── dtu-setu-backend/
│   └── main.py              # FastAPI server, Redis Lua scripts, Streams worker, SQLite WAL
├── frontend/
│   ├── index.html           # Editorial layout, 7 WCAG AA themes, Auth Wall, Print Slip
│   ├── package.json         # TypeScript + Vite build configuration
│   └── src/
│       ├── main.ts          # Session state, auth gate, telemetry polling, print renderer
│       ├── api.ts           # Typed API client with timeout & offline state fallback
│       ├── catalog.ts       # DTU Spring 2026 24-course catalog & slot metadata
│       └── charts.ts        # Interactive seat matrices, waffle lattice, heatmap, .ics export
├── .gitignore
└── README.md
```

---

## Local Setup

### Prerequisites
* Python 3.10+ and a running **Redis** instance (`localhost:6379`)
* Node.js 18+

### 1. Start the Backend
```bash
cd dtu-setu-backend
pip install fastapi uvicorn redis aiosqlite pydantic
redis-server --daemonize yes
uvicorn main:app --host 127.0.0.1 --port 8001 --reload
```

### 2. Start the Frontend
```bash
cd frontend
npm install
npm run dev
```

---

<div align="center">

Built by **Bhumik Aggarwal** · B.Tech Computer Science & Engineering, Delhi Technological University

</div>

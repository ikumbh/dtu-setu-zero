# DTU Setu-Zero

A high-concurrency university course registration engine built to prevent race conditions, seat overbooking, and portal freezes during peak registration windows.

**Live Demo:** [https://wumi.galacticgeeks.com](https://wumi.galacticgeeks.com)

---

## The Problem
During peak course registration windows (like DTU's 4:00 PM elective slot rush), traditional relational database transactions lock rows under heavy read/write contention—causing request timeouts, server hangs, and occasional seat overbooking when hundreds of students hit "Register" in the same second.

## Architecture & How It Works
- **Atomic Seat Locking (Redis + Lua):** Seat availability checks, timetable slot-clash validation, and seat decrements execute inside a single atomic Redis Lua script (`EVAL`), preventing race conditions without heavy database row locks.
- **Asynchronous Persistence (Redis Streams → SQLite):** Confirmed seat locks are pushed to a Redis Stream and drained asynchronously in the background into SQLite (`aiosqlite`), keeping user-facing API latency in the single-digit millisecond range.
- **Frontend (React + TypeScript + Vite):** Real-time course catalog, clash detection, and live seat-capacity visualization.
- **Deployment:** Reverse-proxied via Nginx and managed by `systemd` on an Ubuntu 24.04 ARM64 server.

---

## Load Test Benchmark ("4:00 PM Stampede" Simulation)
Stress-tested using **Locust** with **2,000 simulated concurrent students** (spawning at 200 users/sec) competing for limited seats across core and elective courses:

| Course Code | Seat Capacity | Final Enrolled (`registrations.db`) | Overbooked Seats |
| :--- | :---: | :---: | :---: |
| **CO214** | 30 | **30** | 0 |
| **CO226** | 35 | **35** | 0 |
| **EC216** | 35 | **35** | 0 |
| **FEC07** | 60 | **60** | 0 |

- **Result:** Exact seat-cap accuracy with 0 server errors (`5xx`), cleanly returning HTTP `410 Gone` once a course hits capacity and `409 Conflict` on timetable clashes.

---

## Project Structure
- `dtu-setu-backend/main.py` — FastAPI endpoints, Redis Lua atomic engine, background SQLite worker
- `dtu-setu-backend/locustfile.py` — 2,000-user concurrency load test script
- `frontend/src/` — React + TypeScript UI components & API client
- `frontend/dist/` — Production static bundle served by Nginx

## Running Locally
1. **Start Redis & Backend:**
   ```bash
   cd dtu-setu-backend
   python3 -m venv venv && source venv/bin/activate
   pip install fastapi uvicorn redis aiosqlite
   uvicorn main:app --host 127.0.0.1 --port 8001 --reload
   ```
2. **Start Frontend:**
   ```bash
   cd frontend
   npm install && npm run dev
   ```
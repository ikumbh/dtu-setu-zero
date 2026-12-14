import os
import time
import asyncio
import aiosqlite
import redis.asyncio as redis
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

r = redis.Redis(host="localhost", port=6379, decode_responses=True)
DB_PATH = "registrations.db"
BASE_CORE_CREDITS = 16
MAX_CREDITS = 22

REGISTER_LUA = """
if redis.call("HEXISTS", KEYS[2], ARGV[2]) == 1 then
    return -1
end

local existing = redis.call("HGETALL", KEYS[2])
local usedCredits = tonumber(ARGV[5])
for i = 1, #existing, 2 do
    local val = existing[i + 1]
    local sep = string.find(val, "|")
    local existingSlot = string.sub(val, 1, sep - 1)
    local existingCredits = tonumber(string.sub(val, sep + 1))
    if existingSlot == ARGV[3] then
        return -2
    end
    usedCredits = usedCredits + existingCredits
end

if (usedCredits + tonumber(ARGV[4])) > tonumber(ARGV[6]) then
    return -3
end

local seats = tonumber(redis.call("GET", KEYS[1]))
if not seats or seats <= 0 then
    return 0
end

local remaining = redis.call("DECR", KEYS[1])
redis.call("HSET", KEYS[2], ARGV[2], ARGV[3] .. "|" .. ARGV[4])
redis.call("XADD", KEYS[3], "*", "action", "REGISTER", "roll_no", ARGV[1], "course_id", ARGV[2], "ts", ARGV[7])
return remaining + 1000
"""

DROP_LUA = """
if redis.call("HEXISTS", KEYS[2], ARGV[2]) == 0 then
    return -1
end
redis.call("HDEL", KEYS[2], ARGV[2])
local remaining = redis.call("INCR", KEYS[1])
redis.call("XADD", KEYS[3], "*", "action", "DROP", "roll_no", ARGV[1], "course_id", ARGV[2], "ts", ARGV[3])
return remaining
"""

CORE_COURSES = [
    {"id": "CO102", "code": "CO102", "title": "Data Structures", "credits": 3, "department": "CSE", "schedule": "Mon/Wed 10:00 AM", "status": "Allotted"},
    {"id": "AM102", "code": "AM102", "title": "Mathematics-II", "credits": 3, "department": "Applied Math", "schedule": "Tue/Thu 11:00 AM", "status": "Allotted"},
    {"id": "EC102", "code": "EC102", "title": "Digital Electronics", "credits": 3, "department": "ECE", "schedule": "Mon/Fri 02:00 PM", "status": "Allotted"},
    {"id": "ME106", "code": "ME106", "title": "Workshop Practice", "credits": 2, "department": "Mechanical", "schedule": "Wed 02:00 PM", "status": "Allotted"},
    {"id": "CS104", "code": "CS104", "title": "Web Engineering", "credits": 3, "department": "CSE", "schedule": "Thu 02:00 PM", "status": "Allotted"},
    {"id": "HU102", "code": "HU102", "title": "Technical Communication", "credits": 2, "department": "Humanities", "schedule": "Fri 11:00 AM", "status": "Allotted"},
]

OPEN_ELECTIVES = {
    "CO214": {"code": "CO214", "title": "Python for Data Science", "credits": 3, "department": "CSE", "faculty": "Dr. Rajeev Kumar", "slot": "Slot A", "schedule": "Mon/Wed 04:00 PM", "totalSeats": 30},
    "HU202": {"code": "HU202", "title": "Engineering Economics", "credits": 3, "department": "Humanities", "faculty": "Prof. S. Verma", "slot": "Slot A", "schedule": "Mon/Wed 04:00 PM", "totalSeats": 45},
    "CO218": {"code": "CO218", "title": "Operating Systems", "credits": 3, "department": "CSE", "faculty": "Dr. M. Singh", "slot": "Slot A", "schedule": "Mon/Wed 04:00 PM", "totalSeats": 40},
    "EC216": {"code": "EC216", "title": "IoT & Embedded Systems", "credits": 3, "department": "ECE", "faculty": "Dr. A. Sharma", "slot": "Slot B", "schedule": "Tue/Thu 04:00 PM", "totalSeats": 35},
    "FEC07": {"code": "FEC07", "title": "Financial Literacy", "credits": 2, "department": "DSM", "faculty": "Dr. P. Jain", "slot": "Slot B", "schedule": "Tue/Thu 04:00 PM", "totalSeats": 60},
    "CO222": {"code": "CO222", "title": "Computer Networks", "credits": 3, "department": "CSE", "faculty": "Dr. R. Gupta", "slot": "Slot B", "schedule": "Tue/Thu 04:00 PM", "totalSeats": 40},
    "MG204": {"code": "MG204", "title": "Product Management", "credits": 2, "department": "DSM", "faculty": "Prof. A. Kapoor", "slot": "Slot B", "schedule": "Tue/Thu 04:00 PM", "totalSeats": 45},
    "FEC12": {"code": "FEC12", "title": "Logical Reasoning", "credits": 2, "department": "Humanities", "faculty": "Prof. M. Gupta", "slot": "Slot C", "schedule": "Fri 10:00 AM", "totalSeats": 50},
    "FEC18": {"code": "FEC18", "title": "Entrepreneurship Essentials", "credits": 3, "department": "DSM", "faculty": "Dr. V. Malhotra", "slot": "Slot C", "schedule": "Fri 10:00 AM", "totalSeats": 40},
    "CO226": {"code": "CO226", "title": "Machine Learning Foundations", "credits": 3, "department": "CSE", "faculty": "Dr. S. Roy", "slot": "Slot C", "schedule": "Fri 10:00 AM", "totalSeats": 35},
    "FEC24": {"code": "FEC24", "title": "Photography & Visual Storytelling", "credits": 2, "department": "Design", "faculty": "Prof. K. Nair", "slot": "Slot D", "schedule": "Fri 03:00 PM", "totalSeats": 30},
    "FEC32": {"code": "FEC32", "title": "Cognitive Psychology", "credits": 2, "department": "Humanities", "faculty": "Dr. N. Bose", "slot": "Slot D", "schedule": "Fri 03:00 PM", "totalSeats": 45},
    "CO230": {"code": "CO230", "title": "Cloud & Distributed Systems", "credits": 3, "department": "CSE", "faculty": "Dr. T. Das", "slot": "Slot D", "schedule": "Fri 03:00 PM", "totalSeats": 35},
    "DS201": {"code": "DS201", "title": "Data Visualization", "credits": 3, "department": "CSE", "faculty": "Prof. R. Menon", "slot": "Slot D", "schedule": "Fri 03:00 PM", "totalSeats": 40},
    "EC220": {"code": "EC220", "title": "VLSI Design", "credits": 3, "department": "ECE", "faculty": "Dr. H. Verma", "slot": "Slot E", "schedule": "Sat 10:00 AM", "totalSeats": 30},
    "FEC36": {"code": "FEC36", "title": "Game Design & Unity", "credits": 2, "department": "Design", "faculty": "Prof. D. Sen", "slot": "Slot E", "schedule": "Sat 10:00 AM", "totalSeats": 40},
    "FEC40": {"code": "FEC40", "title": "German Language-I", "credits": 2, "department": "Humanities", "faculty": "Prof. L. Weber", "slot": "Slot E", "schedule": "Sat 10:00 AM", "totalSeats": 50},
    "FEC44": {"code": "FEC44", "title": "Japanese N5 Basics", "credits": 2, "department": "Humanities", "faculty": "Prof. K. Tanaka", "slot": "Slot E", "schedule": "Sat 10:00 AM", "totalSeats": 50},
}

async def seed_redis(force: bool = False):
    if force:
        async for key in r.scan_iter("student_enrolled:*"):
            await r.delete(key)
    for cid, info in OPEN_ELECTIVES.items():
        if force or not await r.exists(f"course_seats:{cid}"):
            await r.set(f"course_seats:{cid}", info["totalSeats"])

async def db_writer_worker():
    last_id = "0-0"
    while True:
        try:
            entries = await r.xread({"registration_stream": last_id}, count=100, block=1000)
            if entries:
                async with aiosqlite.connect(DB_PATH) as db:
                    for _, messages in entries:
                        for msg_id, data in messages:
                            last_id = msg_id
                            if data["action"] == "REGISTER":
                                await db.execute(
                                    "INSERT OR IGNORE INTO registrations (roll_no, course_id, registered_at) VALUES (?, ?, ?)",
                                    (data["roll_no"], data["course_id"], float(data["ts"]))
                                )
                            elif data["action"] == "DROP":
                                await db.execute(
                                    "DELETE FROM registrations WHERE roll_no = ? AND course_id = ?",
                                    (data["roll_no"], data["course_id"])
                                )
                    await db.commit()
        except Exception as e:
            print(f"[DB Worker Warning] {e}")
            await asyncio.sleep(1)

@asynccontextmanager
async def lifespan(app: FastAPI):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA journal_mode=WAL;")
        await db.execute("""
            CREATE TABLE IF NOT EXISTS registrations (
                roll_no TEXT NOT NULL,
                course_id TEXT NOT NULL,
                registered_at REAL NOT NULL,
                PRIMARY KEY (roll_no, course_id)
            )
        """)
        await db.commit()
    await seed_redis(force=False)
    task = asyncio.create_task(db_writer_worker())
    yield
    task.cancel()

app = FastAPI(title="DTU Setu-Zero Engine", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

register_script = r.register_script(REGISTER_LUA)
drop_script = r.register_script(DROP_LUA)

class LoginReq(BaseModel):
    rollNumber: str
    password: str

class CourseActionReq(BaseModel):
    rollNumber: str
    courseId: str

@app.get("/")
async def serve_frontend():
    if os.path.exists("index.html"):
        return FileResponse("index.html")
    return {"status": "DTU Setu-Zero API running", "docs": "/docs"}

@app.post("/api/login")
async def api_login(req: LoginReq):
    roll = req.rollNumber.strip().upper()
    if not roll or not req.password:
        raise HTTPException(status_code=400, detail="Roll number and password required")
    return {
        "rollNumber": roll,
        "name": f"Student ({roll})",
        "branch": "B.Tech CSE - Sem 2",
        "semester": 2,
        "maxCredits": MAX_CREDITS,
        "token": f"dtu-session-{roll}"
    }

@app.get("/api/courses")
async def api_get_courses(rollNumber: str = ""):
    roll = rollNumber.strip().upper()
    cids = list(OPEN_ELECTIVES.keys())

    pipe = r.pipeline()
    for cid in cids:
        pipe.get(f"course_seats:{cid}")
    if roll:
        pipe.hkeys(f"student_enrolled:{roll}")
    res = await pipe.execute()

    locked_ids = res[-1] if roll else []
    electives = []
    for i, cid in enumerate(cids):
        info = OPEN_ELECTIVES[cid]
        seats_left = int(res[i] or 0)
        electives.append({
            "id": cid,
            "code": info["code"],
            "title": info["title"],
            "credits": info["credits"],
            "department": info["department"],
            "faculty": info["faculty"],
            "slot": info["slot"],
            "schedule": info["schedule"],
            "totalSeats": info["totalSeats"],
            "seatsLeft": seats_left,
        })

    return {
        "coreCourses": CORE_COURSES,
        "electives": electives,
        "lockedCourseIds": locked_ids,
    }

@app.post("/api/register")
async def api_register(req: CourseActionReq):
    t0 = time.perf_counter()
    roll = req.rollNumber.strip().upper()
    cid = req.courseId.strip().upper()

    if cid not in OPEN_ELECTIVES:
        raise HTTPException(status_code=404, detail="Course not found")

    course = OPEN_ELECTIVES[cid]
    code = await register_script(
        keys=[f"course_seats:{cid}", f"student_enrolled:{roll}", "registration_stream"],
        args=[roll, cid, course["slot"], str(course["credits"]), str(BASE_CORE_CREDITS), str(MAX_CREDITS), str(time.time())]
    )
    latency_ms = round((time.perf_counter() - t0) * 1000, 2)

    if code >= 1000:
        return {
            "success": True,
            "courseId": cid,
            "seatsLeft": code - 1000,
            "lockLatencyMs": latency_ms
        }
    elif code == -1:
        raise HTTPException(status_code=409, detail="Already locked this elective")
    elif code == -2:
        raise HTTPException(status_code=409, detail=f"Clashes with an already locked {course['slot']} course")
    elif code == -3:
        raise HTTPException(status_code=400, detail=f"Exceeds maximum {MAX_CREDITS}-credit limit")
    else:
        raise HTTPException(status_code=410, detail="Course is full (0 seats left)")

@app.post("/api/drop")
async def api_drop(req: CourseActionReq):
    t0 = time.perf_counter()
    roll = req.rollNumber.strip().upper()
    cid = req.courseId.strip().upper()

    if cid not in OPEN_ELECTIVES:
        raise HTTPException(status_code=404, detail="Course not found")

    code = await drop_script(
        keys=[f"course_seats:{cid}", f"student_enrolled:{roll}", "registration_stream"],
        args=[roll, cid, str(time.time())]
    )
    latency_ms = round((time.perf_counter() - t0) * 1000, 2)

    if code == -1:
        raise HTTPException(status_code=400, detail="Course is not in your locked list")
    return {
        "success": True,
        "courseId": cid,
        "seatsLeft": code,
        "lockLatencyMs": latency_ms
    }

@app.post("/api/reset")
async def api_reset():
    await seed_redis(force=True)
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM registrations")
        await db.commit()
    return {"success": True}

import random
from locust import HttpUser, task, between

class DTUStudent(HttpUser):
    # Minimal wait time to simulate a real 4:00 PM stampede
    wait_time = between(0.05, 0.2)

    def on_start(self):
        # Assign each simulated user a unique DTU roll number
        self.roll_no = f"26/A02/{random.randint(1000, 999999)}"

    @task(3)
    def view_courses(self):
        self.client.get(f"/api/courses?rollNumber={self.roll_no}", name="/api/courses")

    @task(5)
    def stampede_lock_seat(self):
        # Everyone rushes for CO214 (30 seats) and popular electives
        target = random.choice(["CO214", "CO214", "EC216", "FEC07", "CO226"])
        with self.client.post(
            "/api/register",
            json={"rollNumber": self.roll_no, "courseId": target},
            catch_response=True,
            name="/api/register"
        ) as resp:
            # 200 (Locked), 409 (Already locked / Slot clash), and 410 (Course full) are all valid outcomes!
            if resp.status_code in (200, 409, 410):
                resp.success()

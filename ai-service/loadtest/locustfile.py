"""
Locust load test for AI Career Copilot search endpoint.

Run:
    locust -f ai-service/loadtest/locustfile.py --headless -u 50 -r 10 -t 60s --host http://localhost:8000
"""
import os
from locust import HttpUser, task, between


class SearchUser(HttpUser):
    wait_time = between(0.2, 0.8)

    def on_start(self):
        secret = os.environ.get("INTERNAL_API_SECRET", "")
        self.headers = {"Authorization": f"Bearer {secret}"} if secret else {}

    @task(4)
    def search_jobs(self):
        self.client.post(
            "/api/v1/jobs/search",
            json={"query": "Senior Python FastAPI distributed systems remote", "limit": 20},
            headers=self.headers,
        )

    @task(1)
    def health(self):
        self.client.get("/health")

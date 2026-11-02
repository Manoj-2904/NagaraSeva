
import os
from contextlib import asynccontextmanager

import psycopg
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()


def get_db_connection():
    try:
        return psycopg.connect(
            host=os.getenv("DB_HOST", "localhost"),
            port=int(os.getenv("DB_PORT", "5432")),
            dbname=os.getenv("DB_NAME", "nagar_seva"),
            user=os.getenv("DB_USER", "postgres"),
            password=os.getenv("DB_PASSWORD", ""),
            connect_timeout=5,
        )
    except psycopg.Error:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed. Check the backend .env settings.",
        )


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Verify database connectivity when the API starts.
    with get_db_connection() as connection:
        connection.execute("SELECT 1")
    yield


app = FastAPI(
    title="NagarSeva API",
    description="Civic Issue Intelligence and Resolution Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class CivicReport(BaseModel):
    category: str = Field(min_length=1, max_length=100)
    severity: str = Field(pattern="^(Low|Medium|High|Critical)$")
    area: str = Field(min_length=1, max_length=150)
    address: str = Field(default="", max_length=250)
    description: str = Field(min_length=10, max_length=1000)


@app.get("/")
def home():
    return {
        "message": "Welcome to NagarSeva API!",
        "status": "running",
        "project": "NagarSeva",
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "NagarSeva Backend",
    }


@app.post("/api/reports/validate")
def validate_report(report: CivicReport):
    return {
        "message": "Report details validated successfully",
        "saved": False,
        "report": report.model_dump(),
    }


@app.post("/api/reports")
def create_report(report: CivicReport):
    try:
        with get_db_connection() as connection:
            row = connection.execute(
                """
                INSERT INTO civic_reports
                    (category, severity, area, address, description)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id, category, severity, area, address,
                          description, status, created_at
                """,
                (
                    report.category,
                    report.severity,
                    report.area.strip(),
                    report.address.strip(),
                    report.description.strip(),
                ),
            ).fetchone()

        return {
            "message": "Civic report saved successfully",
            "saved": True,
            "report": {
                "id": row[0],
                "category": row[1],
                "severity": row[2],
                "area": row[3],
                "address": row[4],
                "description": row[5],
                "status": row[6],
                "created_at": row[7].isoformat(),
            },
        }

    except HTTPException:
        raise
    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="The report could not be saved. Check the database and table configuration.",
        )

@app.get("/api/reports")
def get_reports():
    try:
        with get_db_connection() as connection:
            rows = connection.execute(
                """
                SELECT id, category, severity, area, address,
                       description, status, created_at
                FROM civic_reports
                ORDER BY created_at DESC, id DESC
                """
            ).fetchall()

        return {
            "total": len(rows),
            "reports": [
                {
                    "id": row[0],
                    "category": row[1],
                    "severity": row[2],
                    "area": row[3],
                    "address": row[4],
                    "description": row[5],
                    "status": row[6],
                    "created_at": row[7].isoformat(),
                }
                for row in rows
            ],
        }

    except HTTPException:
        raise
    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not retrieve civic reports.",
        )


import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

import jwt
import psycopg
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from pwdlib import PasswordHash


# --------------------------------------------------
# ENVIRONMENT CONFIGURATION
# --------------------------------------------------

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ENV_FILE = os.path.join(BASE_DIR, ".env")

load_dotenv(ENV_FILE, override=True)

ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "")
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "")
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "60"))

JWT_ALGORITHM = "HS256"

password_hash = PasswordHash.recommended()
bearer_scheme = HTTPBearer()


# --------------------------------------------------
# DATABASE CONNECTION
# --------------------------------------------------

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
            detail="Database connection failed. Check backend .env settings.",
        )


# --------------------------------------------------
# APPLICATION LIFESPAN
# --------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    if not ADMIN_USERNAME or not ADMIN_PASSWORD or not JWT_SECRET_KEY:
        raise RuntimeError(
            "Set ADMIN_USERNAME, ADMIN_PASSWORD and JWT_SECRET_KEY in backend/.env"
        )

    if len(JWT_SECRET_KEY) < 32:
        raise RuntimeError(
            "JWT_SECRET_KEY must contain at least 32 characters."
        )

    with get_db_connection() as connection:
        connection.execute("SELECT 1")

    yield


# --------------------------------------------------
# FASTAPI APPLICATION
# --------------------------------------------------

app = FastAPI(
    title="NagarSeva API",
    description="Civic Issue Intelligence and Resolution Platform",
    version="1.2.0",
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


# --------------------------------------------------
# REQUEST MODELS
# --------------------------------------------------

class CivicReport(BaseModel):
    category: str = Field(min_length=1, max_length=100)
    severity: str = Field(pattern="^(Low|Medium|High|Critical)$")
    area: str = Field(min_length=1, max_length=150)
    address: str = Field(default="", max_length=250)
    description: str = Field(min_length=10, max_length=1000)


class AdminLogin(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=200)
class ReportStatusUpdate(BaseModel):
    status: str = Field(
        pattern="^(Submitted|In Progress|Resolved)$"
    )

# --------------------------------------------------
# JWT TOKEN GENERATION
# --------------------------------------------------

def create_access_token(username: str):
    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=JWT_EXPIRE_MINUTES
    )

    payload = {
        "sub": username,
        "exp": expires_at,
    }

    return jwt.encode(
        payload,
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM,
    )


# --------------------------------------------------
# JWT TOKEN VERIFICATION
# --------------------------------------------------

def get_current_admin(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)
):
    credentials_error = HTTPException(
        status_code=401,
        detail="Invalid or expired admin token.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        token = credentials.credentials

        payload = jwt.decode(
            token,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
        )

        username = payload.get("sub")

        if username != ADMIN_USERNAME:
            raise credentials_error

        return username

    except jwt.InvalidTokenError:
        raise credentials_error


# --------------------------------------------------
# GENERAL ENDPOINTS
# --------------------------------------------------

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


# --------------------------------------------------
# ADMIN LOGIN
# --------------------------------------------------

@app.post("/api/admin/login")
def admin_login(login: AdminLogin):

    if login.username != ADMIN_USERNAME:
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password.",
        )

    try:
        password_is_valid = password_hash.verify(
            login.password,
            ADMIN_PASSWORD,
        )
    except Exception:
        password_is_valid = False

    if not password_is_valid:
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password.",
        )

    access_token = create_access_token(login.username)

    return {
        "message": "Admin login successful.",
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": JWT_EXPIRE_MINUTES * 60,
    }


# --------------------------------------------------
# ADMIN PROFILE
# --------------------------------------------------

@app.get("/api/admin/me")
def get_admin_profile(
    current_admin: str = Depends(get_current_admin),
):
    return {
        "authenticated": True,
        "username": current_admin,
        "role": "admin",
    }


# --------------------------------------------------
# REPORT VALIDATION
# --------------------------------------------------

@app.post("/api/reports/validate")
def validate_report(report: CivicReport):
    return {
        "message": "Report details validated successfully",
        "saved": False,
        "report": report.model_dump(),
    }


# --------------------------------------------------
# CREATE CIVIC REPORT
# --------------------------------------------------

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


# --------------------------------------------------
# GET ALL REPORTS
# --------------------------------------------------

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


# --------------------------------------------------
# GET ONE REPORT BY ID
# --------------------------------------------------

@app.get("/api/reports/{report_id}")
def get_report_by_id(report_id: int):
    try:
        with get_db_connection() as connection:
            row = connection.execute(
                """
                SELECT id, category, severity, area, address,
                       description, status, created_at
                FROM civic_reports
                WHERE id = %s
                """,
                (report_id,),
            ).fetchone()

        if row is None:
            raise HTTPException(
                status_code=404,
                detail=f"No civic report found with ID {report_id}.",
            )

        return {
            "report": {
                "id": row[0],
                "category": row[1],
                "severity": row[2],
                "area": row[3],
                "address": row[4],
                "description": row[5],
                "status": row[6],
                "created_at": row[7].isoformat(),
            }
        }

    except HTTPException:
        raise
    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not retrieve the requested civic report.",
        )

# --------------------------------------------------
# ADMIN UPDATE REPORT STATUS
# --------------------------------------------------

@app.patch("/api/admin/reports/{report_id}/status")
def update_report_status(
    report_id: int,
    status_update: ReportStatusUpdate,
    current_admin: str = Depends(get_current_admin),
):
    try:
        with get_db_connection() as connection:
            row = connection.execute(
                """
                UPDATE civic_reports
                SET status = %s
                WHERE id = %s
                RETURNING id, category, status
                """,
                (status_update.status, report_id),
            ).fetchone()

        if row is None:
            raise HTTPException(
                status_code=404,
                detail="Civic report not found.",
            )

        return {
            "message": "Report status updated successfully.",
            "report": {
                "id": row[0],
                "category": row[1],
                "status": row[2],
            },
        }

    except HTTPException:
        raise
    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not update report status.",
        )

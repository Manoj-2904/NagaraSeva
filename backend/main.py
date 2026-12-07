
import os
import re
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

import jwt
import psycopg
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Depends, UploadFile, File, Form
from fastapi.staticfiles import StaticFiles
from pathlib import Path
from uuid import uuid4
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from pwdlib import PasswordHash

# --------------------------------------------------
# ENVIRONMENT CONFIGURATION
# --------------------------------------------------

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = Path(BASE_DIR) / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
ENV_FILE = os.path.join(BASE_DIR, ".env")

load_dotenv(ENV_FILE, override=True)

ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "")
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "")
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "60"))

JWT_ALGORITHM = "HS256"
MAX_PHOTO_SIZE = 5 * 1024 * 1024

ALLOWED_PHOTO_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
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
    version="1.6.0",
    lifespan=lifespan,
)
app.mount(
    "/uploads",
    StaticFiles(directory=UPLOAD_DIR),
    name="uploads",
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


class CitizenRegistration(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: str = Field(min_length=5, max_length=254)
    mobile: str = Field(min_length=7, max_length=20)
    password: str = Field(min_length=8, max_length=200)


class CitizenLogin(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=1, max_length=200)


class ReportStatusUpdate(BaseModel):
    status: str = Field(
        pattern="^(Submitted|In Progress|Resolved)$"
    )


class DepartmentAssignment(BaseModel):
    department_id: int = Field(gt=0)

# --------------------------------------------------
# JWT TOKEN GENERATION
# --------------------------------------------------

def create_access_token(username: str):
    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=JWT_EXPIRE_MINUTES
    )

    payload = {
        "sub": username,
        "role": "admin",
        "exp": expires_at,
    }

    return jwt.encode(
        payload,
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM,
    )


def create_citizen_access_token(user_id: int, role: str):
    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=JWT_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "role": role,
        "exp": expires_at,
    }

    return jwt.encode(
        payload,
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM,
    )

# --------------------------------------------------
# JWT TOKEN VERIFICATION - ADMIN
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
        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
        )

        username = payload.get("sub")

        if username != ADMIN_USERNAME or payload.get("role") != "admin":
            raise credentials_error

        return username

    except jwt.InvalidTokenError:
        raise credentials_error

# --------------------------------------------------
# JWT TOKEN VERIFICATION - CITIZEN
# --------------------------------------------------

def get_current_citizen(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)
):
    credentials_error = HTTPException(
        status_code=401,
        detail="Invalid or expired citizen token. Please log in again.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
        )

        user_id = payload.get("sub")
        role = payload.get("role")

        if role != "citizen" or not user_id:
            raise credentials_error

        try:
            user_id = int(user_id)
        except (ValueError, TypeError):
            raise credentials_error

        with get_db_connection() as connection:
            user = connection.execute(
                """
                SELECT id, full_name, email, mobile, role, is_active
                FROM public.users
                WHERE id = %s
                """,
                (user_id,),
            ).fetchone()

        if user is None or user[4] != "citizen" or not user[5]:
            raise HTTPException(
                status_code=403,
                detail="Citizen account is inactive or unavailable.",
            )

        return {
            "id": user[0],
            "full_name": user[1],
            "email": user[2],
            "mobile": user[3],
            "role": user[4],
        }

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
# CITIZEN REGISTRATION
# --------------------------------------------------

@app.post("/api/auth/register", status_code=201)
def register_citizen(registration: CitizenRegistration):

    full_name = registration.full_name.strip()
    email = registration.email.strip().lower()
    mobile = registration.mobile.strip()
    password = registration.password

    if len(full_name) < 2:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid full name.",
        )

    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid email address.",
        )

    normalized_mobile = mobile.replace("+", "").replace("-", "").replace(" ", "")

    if not normalized_mobile.isdigit():
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid mobile number.",
        )

    hashed_password = password_hash.hash(password)

    try:
        with get_db_connection() as connection:
            row = connection.execute(
                """
                INSERT INTO public.users
                    (full_name, email, mobile, password_hash, role)
                VALUES (%s, %s, %s, %s, 'citizen')
                RETURNING id, full_name, email, mobile, role, created_at
                """,
                (
                    full_name,
                    email,
                    mobile,
                    hashed_password,
                ),
            ).fetchone()

        return {
            "message": "Citizen account created successfully. You can now log in.",
            "user": {
                "id": row[0],
                "full_name": row[1],
                "email": row[2],
                "mobile": row[3],
                "role": row[4],
                "created_at": row[5].isoformat(),
            },
        }

    except psycopg.errors.UniqueViolation:
        raise HTTPException(
            status_code=409,
            detail="An account with this email or mobile number already exists.",
        )

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Registration could not be completed. Please try again.",
        )

# --------------------------------------------------
# CITIZEN LOGIN
# --------------------------------------------------

@app.post("/api/auth/login")
def citizen_login(login: CitizenLogin):

    email = login.email.strip().lower()

    try:
        with get_db_connection() as connection:
            user = connection.execute(
                """
                SELECT id, full_name, email, mobile,
                       password_hash, role, is_active
                FROM public.users
                WHERE email = %s
                  AND role = 'citizen'
                """,
                (email,),
            ).fetchone()

        if user is None:
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password.",
            )

        if not user[6]:
            raise HTTPException(
                status_code=403,
                detail="Your account is inactive. Please contact the administrator.",
            )

        try:
            password_is_valid = password_hash.verify(
                login.password,
                user[4],
            )
        except Exception:
            password_is_valid = False

        if not password_is_valid:
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password.",
            )

        access_token = create_citizen_access_token(
            user_id=user[0],
            role=user[5],
        )

        return {
            "message": "Citizen login successful.",
            "access_token": access_token,
            "token_type": "bearer",
            "expires_in": JWT_EXPIRE_MINUTES * 60,
            "user": {
                "id": user[0],
                "full_name": user[1],
                "email": user[2],
                "mobile": user[3],
                "role": user[5],
            },
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Login could not be completed. Please try again.",
        )

# --------------------------------------------------
# CITIZEN PROFILE
# --------------------------------------------------

@app.get("/api/auth/me")
def get_citizen_profile(
    current_citizen: dict = Depends(get_current_citizen),
):
    return {
        "authenticated": True,
        "user": current_citizen,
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
# DEPARTMENT MANAGEMENT - ADMIN ONLY
# --------------------------------------------------

@app.get("/api/admin/departments")
def get_departments(
    current_admin: str = Depends(get_current_admin),
):
    try:
        with get_db_connection() as connection:
            rows = connection.execute(
                """
                SELECT id, name, description, is_active, created_at
                FROM public.departments
                WHERE is_active = TRUE
                ORDER BY name
                """
            ).fetchall()

        return {
            "total": len(rows),
            "departments": [
                {
                    "id": row[0],
                    "name": row[1],
                    "description": row[2],
                    "is_active": row[3],
                    "created_at": row[4].isoformat(),
                }
                for row in rows
            ],
        }

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not retrieve departments.",
        )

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
# CREATE CIVIC REPORT - CITIZEN ONLY
# --------------------------------------------------

@app.post("/api/reports", status_code=201)
def create_report(
    category: str = Form(...),
    severity: str = Form(...),
    area: str = Form(...),
    address: str = Form(""),
    description: str = Form(...),
    photo: UploadFile | None = File(None),
    latitude: float | None = Form(None),
    longitude: float | None = Form(None),
    current_citizen: dict = Depends(get_current_citizen),
):
    if (latitude is None) != (longitude is None) or (latitude is not None and not (-90 <= latitude <= 90 and -180 <= longitude <= 180)):
        raise HTTPException(status_code=422, detail="Invalid location coordinates.")
    saved_photo_path = None

    try:
        # Validate report details
        try:
            report = CivicReport(
                category=category.strip(),
                severity=severity.strip(),
                area=area.strip(),
                address=address.strip(),
                description=description.strip(),
            )
        except ValueError:
            raise HTTPException(
                status_code=422,
                detail="Please enter valid report details.",
            )

        photo_filename = None

        # Validate and save uploaded photo
        if photo and photo.filename:
            extension = ALLOWED_PHOTO_TYPES.get(photo.content_type)

            if not extension:
                raise HTTPException(
                    status_code=400,
                    detail="Only JPG, PNG and WebP images are allowed.",
                )

            image_data = photo.file.read(MAX_PHOTO_SIZE + 1)

            if not image_data:
                raise HTTPException(
                    status_code=400,
                    detail="The uploaded photo is empty.",
                )

            if len(image_data) > MAX_PHOTO_SIZE:
                raise HTTPException(
                    status_code=400,
                    detail="Photo size must not exceed 5 MB.",
                )

            valid_signature = (
                (
                    extension == ".jpg"
                    and image_data.startswith(b"\xff\xd8\xff")
                )
                or (
                    extension == ".png"
                    and image_data.startswith(b"\x89PNG\r\n\x1a\n")
                )
                or (
                    extension == ".webp"
                    and image_data[:4] == b"RIFF"
                    and image_data[8:12] == b"WEBP"
                )
            )

            if not valid_signature:
                raise HTTPException(
                    status_code=400,
                    detail="The uploaded file is not a valid image.",
                )

            photo_filename = f"{uuid4().hex}{extension}"
            saved_photo_path = UPLOAD_DIR / photo_filename
            saved_photo_path.write_bytes(image_data)

        # Save report details in PostgreSQL
        with get_db_connection() as connection:
            row = connection.execute(
                """
                INSERT INTO public.civic_reports
                    (
                        user_id, category, severity, area,
                        address, description, photo_path, latitude, longitude
                    )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id, user_id, category, severity, area,
                          address, description, status, created_at,
                          photo_path
                """,
                (
                    current_citizen["id"],
                    report.category,
                    report.severity,
                    report.area,
                    report.address,
                    report.description,
                    photo_filename, latitude, longitude,
                ),
            ).fetchone()

        return {
            "message": "Civic report saved successfully",
            "saved": True,
            "report": {
                "id": row[0],
                "user_id": row[1],
                "category": row[2],
                "severity": row[3],
                "area": row[4],
                "address": row[5],
                "description": row[6],
                "status": row[7],
                "created_at": row[8].isoformat(),
                "photo_url": (
                    f"/uploads/{row[9]}" if row[9] else None
                ),
            },
        }

    except HTTPException:
        if saved_photo_path and saved_photo_path.exists():
            saved_photo_path.unlink()
        raise

    except psycopg.Error:
        if saved_photo_path and saved_photo_path.exists():
            saved_photo_path.unlink()

        raise HTTPException(
            status_code=500,
            detail="The report could not be saved. Please try again.",
        )

    finally:
        if photo:
            photo.file.close()


# --------------------------------------------------
# GET ALL REPORTS - ADMIN ONLY (WITH SLA TRACKING)
# --------------------------------------------------

@app.get("/api/reports")
def get_reports(
    current_admin: str = Depends(get_current_admin),
):
    try:
        with get_db_connection() as connection:
            rows = connection.execute(
                """
                SELECT
                    r.id,
                    r.user_id,
                    r.category,
                    r.severity,
                    r.area,
                    r.address,
                    r.description,
                    r.status,
                    r.created_at,
                    r.department_id,
                    d.name AS department_name,
                    r.photo_path,
                    r.sla_deadline,
                    CASE
                        WHEN LOWER(TRIM(r.status)) = 'resolved'
                            THEN 'Resolved'

                        WHEN r.sla_deadline IS NULL
                            THEN 'Not Set'

                        WHEN CURRENT_TIMESTAMP > r.sla_deadline
                            THEN 'Overdue'

                        WHEN CURRENT_TIMESTAMP >=
                             r.sla_deadline - INTERVAL '12 hours'
                            THEN 'Due Soon'

                        ELSE 'On Track'
                    END AS sla_status,
                    r.escalation_level, r.escalation_reason, r.escalated_at, r.latitude, r.longitude, r.resolution_photo, r.resolution_remarks

                FROM public.civic_reports AS r

                LEFT JOIN public.departments AS d
                    ON d.id = r.department_id

                ORDER BY r.created_at DESC, r.id DESC
                """
            ).fetchall()

            reports = []

            for row in rows:
                sla_status = row[13]

                report_data = {
                    "id": row[0],
                    "user_id": row[1],
                    "category": row[2],
                    "severity": row[3],
                    "area": row[4],
                    "address": row[5],
                    "description": row[6],
                    "status": row[7],

                    "created_at": (
                        row[8].isoformat()
                        if row[8] else None
                    ),

                    "department_id": row[9],
                    "department_name": row[10],

                    "photo_url": (
                        f"/uploads/{row[11]}"
                        if row[11] else None
                    ),

                    "sla_deadline": (
                        row[12].isoformat()
                        if row[12] else None
                    ),

                    "sla_status": sla_status,
                    "is_overdue": sla_status == "Overdue",
                    "escalation_level": row[14],
                    "escalation_reason": row[15],
                    "escalated_at": row[16].isoformat() if row[16] else None,
                    "latitude": row[17], "longitude": row[18],
                    "resolution_photo_url": f"/uploads/{row[19]}" if row[19] else None, "resolution_remarks": row[20],
                }

                reports.append(report_data)

            overdue_count = sum(
                1 for report in reports
                if report["is_overdue"]
            )

            due_soon_count = sum(
                1 for report in reports
                if report["sla_status"] == "Due Soon"
            )

            return {
                "total": len(reports),
                "overdue_count": overdue_count,
                "due_soon_count": due_soon_count,
                "reports": reports,
            }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not retrieve civic reports.",
        )

# --------------------------------------------------
# GET CITIZEN'S OWN REPORTS
# --------------------------------------------------

@app.get("/api/citizen/reports")
def get_my_reports(
    current_citizen: dict = Depends(get_current_citizen),
):
    try:
        with get_db_connection() as connection:
            rows = connection.execute(
                """
                SELECT r.id, r.category, r.severity,
                       r.area, r.address, r.description,
                       r.status, r.created_at,
                       r.department_id, d.name, r.photo_path, r.resolution_photo, r.resolution_remarks, r.sla_deadline
                FROM public.civic_reports AS r
                LEFT JOIN public.departments AS d
                    ON d.id = r.department_id
                WHERE r.user_id = %s
                ORDER BY r.created_at DESC, r.id DESC
                """,
                (current_citizen["id"],),
            ).fetchall()

        return {
            "total": len(rows),
            "reports": [
                {
                    "id": row[0],
                    "citizen_name": current_citizen["full_name"],
                    "sla_deadline": row[13].isoformat() if row[13] else None,
                    "category": row[1],
                    "severity": row[2],
                    "area": row[3],
                    "address": row[4],
                    "description": row[5],
                    "status": row[6],
                    "created_at": row[7].isoformat(),
                    "department_id": row[8],
                    "department_name": row[9],
                    "resolution_photo_url": f"/uploads/{row[11]}" if row[11] else None, "resolution_remarks": row[12],
                    "photo_url": (
                        f"/uploads/{row[10]}" if row[10] else None
                    ),
                }
                for row in rows
            ],
        }

    except HTTPException:
        raise
    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not retrieve your reports.",
        )


# --------------------------------------------------
# GET ONE REPORT - ADMIN ONLY
# --------------------------------------------------

@app.get("/api/reports/{report_id}")
def get_report_by_id(
    report_id: int,
    current_admin: str = Depends(get_current_admin),
):
    try:
        with get_db_connection() as connection:
            row = connection.execute(
                """
                SELECT r.id, r.user_id, r.category,
                       r.severity, r.area, r.address,
                       r.description, r.status,
                       r.created_at, r.department_id,
                       d.name, r.photo_path, r.sla_deadline,
                       r.escalation_level, r.escalation_reason, r.escalated_at, r.resolution_photo, r.resolution_remarks
                FROM public.civic_reports AS r
                LEFT JOIN public.departments AS d
                    ON d.id = r.department_id
                WHERE r.id = %s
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
                "user_id": row[1],
                "category": row[2],
                "severity": row[3],
                "area": row[4],
                "address": row[5],
                "description": row[6],
                "status": row[7],
                "created_at": row[8].isoformat(),
                "department_id": row[9],
                "department_name": row[10],
                "sla_deadline": row[12].isoformat() if row[12] else None,
                "escalation_level": row[13],
                "escalation_reason": row[14],
                "escalated_at": row[15].isoformat() if row[15] else None,
                "resolution_photo_url": f"/uploads/{row[16]}" if row[16] else None, "resolution_remarks": row[17],
                "photo_url": (
                    f"/uploads/{row[11]}" if row[11] else None
                ),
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
# GET ONE CITIZEN-OWNED REPORT
# --------------------------------------------------

@app.get("/api/citizen/reports/{report_id}")
def get_my_report_by_id(
    report_id: int,
    current_citizen: dict = Depends(get_current_citizen),
):
    try:
        with get_db_connection() as connection:
            row = connection.execute(
                """
                SELECT r.id, r.category, r.severity, r.area, r.address,
                       r.description, r.status, r.created_at,
                       r.department_id, d.name
                FROM public.civic_reports AS r
                LEFT JOIN public.departments AS d ON d.id = r.department_id
                WHERE r.id = %s AND r.user_id = %s
                """,
                (report_id, current_citizen["id"]),
            ).fetchone()

        if row is None:
            raise HTTPException(
                status_code=404,
                detail="Report not found in your account.",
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
                "department_id": row[8],
                "department_name": row[9],
            }
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not retrieve your report.",
        )

# --------------------------------------------------
# ADMIN ASSIGN REPORT TO DEPARTMENT
# --------------------------------------------------

@app.patch("/api/admin/reports/{report_id}/department")
def assign_report_department(
    report_id: int,
    assignment: DepartmentAssignment,
    current_admin: str = Depends(get_current_admin),
):
    try:
        with get_db_connection() as connection:
            department = connection.execute(
                """
                SELECT id, name
                FROM public.departments
                WHERE id = %s AND is_active = TRUE
                """,
                (assignment.department_id,),
            ).fetchone()

            if department is None:
                raise HTTPException(
                    status_code=404,
                    detail="Department not found or inactive.",
                )

            report = connection.execute(
                """
                UPDATE public.civic_reports
                SET department_id = %s
                WHERE id = %s
                RETURNING id, category, department_id
                """,
                (assignment.department_id, report_id),
            ).fetchone()

            if report is None:
                raise HTTPException(
                    status_code=404,
                    detail="Civic report not found.",
                )

        return {
            "message": "Report assigned to department successfully.",
            "report": {
                "id": report[0],
                "category": report[1],
                "department_id": report[2],
                "department_name": department[1],
            },
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not assign the report to the department.",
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

            # Get the existing report and its current owner
            existing_report = connection.execute(
                """
                SELECT id, user_id, category, status, resolution_photo
                FROM public.civic_reports
                WHERE id = %s
                FOR UPDATE
                """,
                (report_id,),
            ).fetchone()

            if existing_report is None:
                raise HTTPException(
                    status_code=404,
                    detail="Civic report not found.",
                )

            old_status = existing_report[3]
            new_status = status_update.status
            citizen_id = existing_report[1]
            if new_status == "Resolved" and old_status != "Resolved" and not existing_report[4]:
                raise HTTPException(status_code=409, detail="Open report details and upload resolution proof first.")

            # Update report status
            row = connection.execute(
                """
                UPDATE public.civic_reports
                SET status = %s
                WHERE id = %s
                RETURNING id, category, status
                """,
                (new_status, report_id),
            ).fetchone()

            # Record status history only when status changes
            if old_status != new_status:

                connection.execute(
                    """
                    INSERT INTO public.report_status_history
                    (report_id, old_status, new_status, remarks)
                    VALUES (%s, %s, %s, %s)
                    """,
                    (
                        report_id,
                        old_status,
                        new_status,
                        f"Updated by admin: {current_admin}",
                    ),
                )

                # Create citizen notification
                connection.execute(
                    """
                    INSERT INTO public.notifications
                    (user_id, report_id, title, message)
                    VALUES (%s, %s, %s, %s)
                    """,
                    (
                        citizen_id,
                        report_id,
                        "Report Status Updated",
                        f"Your report #{report_id} status changed "
                        f"from {old_status} to {new_status}.",
                    ),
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
    
# --------------------------------------------------
# GET CITIZEN NOTIFICATIONS
# --------------------------------------------------

@app.get("/api/citizen/notifications")
def get_citizen_notifications(
    current_citizen: dict = Depends(get_current_citizen),
):
    try:
        with get_db_connection() as connection:
            rows = connection.execute(
                """
                SELECT id, report_id, title, message,
                       is_read, created_at
                FROM public.notifications
                WHERE user_id = %s
                ORDER BY created_at DESC, id DESC
                """,
                (current_citizen["id"],),
            ).fetchall()

            unread_count = connection.execute(
                """
                SELECT COUNT(*)
                FROM public.notifications
                WHERE user_id = %s AND is_read = FALSE
                """,
                (current_citizen["id"],),
            ).fetchone()[0]

        return {
            "total": len(rows),
            "unread_count": unread_count,
            "notifications": [
                {
                    "id": row[0],
                    "report_id": row[1],
                    "title": row[2],
                    "message": row[3],
                    "is_read": row[4],
                    "created_at": row[5].isoformat(),
                }
                for row in rows
            ],
        }

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not retrieve notifications.",
        )

# --------------------------------------------------
# MARK CITIZEN NOTIFICATION AS READ
# --------------------------------------------------

@app.patch("/api/citizen/notifications/{notification_id}/read")
def mark_notification_as_read(
    notification_id: int,
    current_citizen: dict = Depends(get_current_citizen),
):
    try:
        with get_db_connection() as connection:
            row = connection.execute(
                """
                UPDATE public.notifications
                SET is_read = TRUE
                WHERE id = %s AND user_id = %s
                RETURNING id, is_read
                """,
                (notification_id, current_citizen["id"]),
            ).fetchone()

        if row is None:
            raise HTTPException(
                status_code=404,
                detail="Notification not found.",
            )

        return {
            "message": "Notification marked as read.",
            "notification": {
                "id": row[0],
                "is_read": row[1],
            },
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not update notification.",
        )

# --------------------------------------------------
# GET CITIZEN REPORT STATUS HISTORY
# --------------------------------------------------

@app.get("/api/citizen/reports/{report_id}/history")
def get_citizen_report_history(
    report_id: int,
    current_citizen: dict = Depends(get_current_citizen),
):
    try:
        with get_db_connection() as connection:

            # Verify that the report belongs to this citizen
            report = connection.execute(
                """
                SELECT id
                FROM public.civic_reports
                WHERE id = %s AND user_id = %s
                """,
                (report_id, current_citizen["id"]),
            ).fetchone()

            if report is None:
                raise HTTPException(
                    status_code=404,
                    detail="Report not found in your account.",
                )

            rows = connection.execute(
                """
                SELECT id, old_status, new_status,
                       remarks, created_at
                FROM public.report_status_history
                WHERE report_id = %s
                ORDER BY created_at ASC, id ASC
                """,
                (report_id,),
            ).fetchall()

        return {
            "report_id": report_id,
            "total": len(rows),
            "history": [
                {
                    "id": row[0],
                    "old_status": row[1],
                    "new_status": row[2],
                    "remarks": row[3],
                    "created_at": row[4].isoformat(),
                }
                for row in rows
            ],
        }

    except HTTPException:
        raise

    except psycopg.Error:
        raise HTTPException(
            status_code=500,
            detail="Could not retrieve report status history.",
        )


# --------------------------------------------------
# ESCALATION MANAGEMENT - ADMIN ONLY
# --------------------------------------------------

class EscalationRequest(BaseModel):
    level: int = Field(ge=1, le=3, strict=True)
    reason: str = Field(min_length=5, max_length=500)


@app.get("/api/admin/escalations")
def get_escalations(current_admin: str = Depends(get_current_admin)):
    reports = get_reports(current_admin)["reports"]
    escalated = [r for r in reports if r["escalation_level"] > 0]
    eligible = [r for r in reports if r["is_overdue"] and r["escalation_level"] < 3]
    escalated.sort(key=lambda r: (r["escalation_level"], r["escalated_at"] or ""), reverse=True)
    return {"total": len(escalated), "reports": escalated,
            "eligible_count": len(eligible), "eligible_reports": eligible}


@app.patch("/api/admin/reports/{report_id}/escalate")
def escalate_report(report_id: int, payload: EscalationRequest,
                    current_admin: str = Depends(get_current_admin)):
    reason = payload.reason.strip()
    if len(reason) < 5:
        raise HTTPException(status_code=422, detail="Enter a reason of at least 5 characters.")
    try:
        with get_db_connection() as connection:
            report = connection.execute(
                """
                SELECT user_id, status, escalation_level,
                       sla_deadline < CURRENT_TIMESTAMP
                FROM public.civic_reports WHERE id = %s FOR UPDATE
                """, (report_id,)
            ).fetchone()
            if report is None:
                raise HTTPException(status_code=404, detail="Civic report not found.")
            if report[1].strip().lower() == "resolved" or not report[3]:
                raise HTTPException(status_code=409, detail="Only unresolved overdue reports can be escalated.")
            if payload.level != report[2] + 1:
                raise HTTPException(status_code=409, detail="Escalation must increase by exactly one level, up to level 3.")
            row = connection.execute(
                """
                UPDATE public.civic_reports
                SET escalation_level = %s, escalation_reason = %s,
                    escalated_at = CURRENT_TIMESTAMP
                WHERE id = %s
                RETURNING id, escalation_level, escalation_reason, escalated_at
                """, (payload.level, reason, report_id)
            ).fetchone()
            if report[0] is not None:
                connection.execute(
                    """
                    INSERT INTO public.notifications (user_id, report_id, title, message)
                    VALUES (%s, %s, %s, %s)
                    """, (report[0], report_id, "Report Escalated",
                          f"Your report #{report_id} has been escalated to level {payload.level} for further attention.")
                )
        return {"message": "Report escalated successfully.", "report": {
            "id": row[0], "escalation_level": row[1],
            "escalation_reason": row[2], "escalated_at": row[3].isoformat()}}
    except HTTPException:
        raise
    except psycopg.Error:
        raise HTTPException(status_code=500, detail="Could not escalate report.")


@app.post("/api/admin/reports/{report_id}/resolution")
def resolve_with_proof(report_id: int, remarks: str = Form(...), photo: UploadFile = File(...), current_admin: str = Depends(get_current_admin)):
    remarks = remarks.strip()
    if not 5 <= len(remarks) <= 1000:
        raise HTTPException(422, "Enter 5–1000 characters of resolution remarks.")
    extension = ALLOWED_PHOTO_TYPES.get(photo.content_type)
    data = photo.file.read(MAX_PHOTO_SIZE + 1)
    photo.file.close()
    valid = (extension == '.jpg' and data.startswith(b'\xff\xd8\xff')) or (extension == '.png' and data.startswith(b'\x89PNG\r\n\x1a\n')) or (extension == '.webp' and data[:4] == b'RIFF' and data[8:12] == b'WEBP')
    if not valid or len(data) > MAX_PHOTO_SIZE:
        raise HTTPException(400, "Upload a valid JPG, PNG or WebP image up to 5 MB.")
    filename = f"{uuid4().hex}{extension}"
    path = UPLOAD_DIR / filename
    try:
        with get_db_connection() as connection:
            row = connection.execute("SELECT user_id, status FROM public.civic_reports WHERE id=%s FOR UPDATE", (report_id,)).fetchone()
            if not row:
                raise HTTPException(404, "Report not found.")
            if row[1] == 'Resolved':
                raise HTTPException(409, "Report is already resolved.")
            path.write_bytes(data)
            connection.execute("UPDATE public.civic_reports SET status='Resolved', resolution_photo=%s, resolution_remarks=%s WHERE id=%s", (filename, remarks, report_id))
            connection.execute("INSERT INTO public.report_status_history (report_id,old_status,new_status,remarks) VALUES (%s,%s,'Resolved',%s)", (report_id,row[1],remarks))
            if row[0] is not None:
                connection.execute("INSERT INTO public.notifications (user_id,report_id,title,message) VALUES (%s,%s,%s,%s)", (row[0],report_id,'Report Resolved',f'Report #{report_id} has been resolved with photographic evidence.'))
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return {"report":{"id":report_id,"status":"Resolved","resolution_photo_url":f"/uploads/{filename}","resolution_remarks":remarks}}

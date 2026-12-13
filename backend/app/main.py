"""FastAPI application entrypoint — Web Workstream Backend."""
from __future__ import annotations

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import adaptive, professional, textbooks, assessments, assignments_variants, initial_assessment, child_accounts, classrooms_invitations, feedback_collab, profiles_children
from app.config import get_settings
from app.integrations.ai_client import get_ai_service

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description=(
        "Backend applicatif de la plateforme d'inclusion éducative. "
        "Gère l'authentification, les autorisations, la persistance, la génération de PDF "
        "et l'intégration typée avec le service IA externe."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted({settings.frontend_origin, settings.frontend_origin.replace("127.0.0.1", "localhost"), settings.frontend_origin.replace("localhost", "127.0.0.1"), "http://127.0.0.1:3000", "http://localhost:3000"}),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(profiles_children.router)
app.include_router(assessments.router)
app.include_router(initial_assessment.router)
app.include_router(classrooms_invitations.router)
app.include_router(assignments_variants.router)
app.include_router(feedback_collab.router)
app.include_router(child_accounts.router)
app.include_router(adaptive.router)
app.include_router(professional.router)
app.include_router(textbooks.router)
app.include_router(textbooks.child_router)


from app.db import DB, InMemoryDB, get_db, is_local_dev_db
from pydantic import BaseModel, Field
import uuid


class DevAuthBody(BaseModel):
    email: str
    password: str = ""
    role: str = Field(default="parent", pattern="^(parent|teacher)$")
    display_name: str = ""
    locale: str = Field(default="fr", pattern="^(fr|ar)$")


@app.get("/api/health", tags=["system"])
def health():
    ai = get_ai_service()
    return {
        "status": "ok",
        "environment": settings.environment,
        "storage": "local_dev_memory" if is_local_dev_db() else "supabase",
        "ai": ai.health(),
        "contract_version": settings.ai_contract_version,
    }


@app.post("/api/dev-auth/login", tags=["local-dev"])
def dev_login(body: DevAuthBody, db: DB = Depends(get_db)):
    """Available ONLY in development when SUPABASE_URL is unset, so the jury demo can run locally."""
    if not isinstance(db, InMemoryDB) or settings.environment != "development":
        from fastapi import HTTPException
        raise HTTPException(404, detail={"code": "not_found", "message": "Not found"})
    from scripts.seed_demo import DEMO_ACCOUNTS
    acc = next((a for a in DEMO_ACCOUNTS if a["email"].lower() == body.email.strip().lower()), None)
    if acc:
        return {"access_token": f"dev:{acc['id']}", "user": {"id": acc["id"], "email": acc["email"], "role": acc["role"], "display_name": acc["display_name"]}}
    # Check custom registered dev accounts
    existing = next((p for p in db.table("profiles").select("*").execute().data if (p.get("email") or "").lower() == body.email.strip().lower()), None)
    if existing:
        return {"access_token": f"dev:{existing['id']}", "user": {"id": existing["id"], "email": body.email, "role": existing["role"], "display_name": existing["display_name"]}}
    from fastapi import HTTPException
    raise HTTPException(401, detail={"code": "invalid_credentials", "message": "Compte introuvable. Utilisez un compte de démonstration ou créez un compte."})


@app.post("/api/dev-auth/register", tags=["local-dev"])
def dev_register(body: DevAuthBody, db: DB = Depends(get_db)):
    if not isinstance(db, InMemoryDB) or settings.environment != "development":
        from fastapi import HTTPException
        raise HTTPException(404, detail={"code": "not_found", "message": "Not found"})
    uid = str(uuid.uuid4())
    name = body.display_name.strip() or body.email.split("@")[0]
    db.table("profiles").insert({"id": uid, "role": body.role, "display_name": name, "locale": body.locale, "email": body.email.strip().lower(), "onboarding_completed": False}).execute()
    return {"access_token": f"dev:{uid}", "user": {"id": uid, "email": body.email, "role": body.role, "display_name": name}}

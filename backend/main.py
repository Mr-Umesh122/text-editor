from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from pathlib import Path
from datetime import datetime, timezone
from threading import RLock
import csv, uuid

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"
DATA_DIR = ROOT / "data"
CSV_FILE = DATA_DIR / "documents.csv"
FIELDS = ["id", "title", "content", "tags", "created_at", "updated_at"]
lock = RLock()

app = FastAPI(title="Text Editor API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

class DocumentCreate(BaseModel):
    title: str = Field(
        default="Untitled document",
        min_length=1,
        max_length=200,
        description="Document title"
    )
    content: str = Field(
        default="",
        max_length=500000,
        description="Document content"
    )
    tags: str = Field(
        default="",
        max_length=1000,
        description="Document tags"
    )

class DocumentUpdate(BaseModel):
    title: str | None = Field(
        default=None,
        min_length=1,
        max_length=200
    )
    content: str | None = Field(
        default=None,
        max_length=500000
    )
    tags: str | None = Field(
        default=None,
        max_length=1000
    )
def ensure_storage():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not CSV_FILE.exists():
        with CSV_FILE.open("w", newline="", encoding="utf-8") as f:
            csv.DictWriter(f, fieldnames=FIELDS).writeheader()

def read_documents():
    ensure_storage()
    with lock, CSV_FILE.open("r", newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))

def write_documents(rows):
    ensure_storage()
    temp = CSV_FILE.with_suffix(".tmp")
    with lock, temp.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)
    temp.replace(CSV_FILE)

def now():
    return datetime.now(timezone.utc).isoformat()

@app.get("/api/health")
def health():
    return {"status": "ok", "storage": "CSV"}

@app.get("/api/documents")
def list_documents():
    rows = read_documents()
    rows.sort(key=lambda d: d.get("updated_at", ""), reverse=True)
    return rows

@app.post("/api/documents", status_code=201)
def create_document(payload: DocumentCreate):
    rows = read_documents()
    timestamp = now()
    doc = {
        "id": str(uuid.uuid4()),
        "title": payload.title.strip() or "Untitled document",
        "content": payload.content,
        "tags": payload.tags,
        "created_at": timestamp,
        "updated_at": timestamp,
    }
    rows.append(doc)
    write_documents(rows)
    return doc

@app.get("/api/documents/{document_id}")
def get_document(document_id: str):
    for doc in read_documents():
        if doc["id"] == document_id:
            return doc
    raise HTTPException(status_code=404, detail="Document not found")

@app.put("/api/documents/{document_id}")
def update_document(document_id: str, payload: DocumentUpdate):
    rows = read_documents()
    for doc in rows:
        if doc["id"] == document_id:
            updates = payload.model_dump(exclude_unset=True)
            for key, value in updates.items():
                if value is not None:
                    doc[key] = value
            doc["title"] = doc["title"].strip() or "Untitled document"
            doc["updated_at"] = now()
            write_documents(rows)
            return doc
    raise HTTPException(status_code=404, detail="Document not found")

@app.delete("/api/documents/{document_id}")
def delete_document(document_id: str):
    rows = read_documents()
    filtered = [d for d in rows if d["id"] != document_id]
    if len(filtered) == len(rows):
        raise HTTPException(status_code=404, detail="Document not found")
    write_documents(filtered)
    return {"deleted": True}

@app.get("/")
def home():
    return FileResponse(FRONTEND / "index.html")

app.mount("/", StaticFiles(directory=FRONTEND), name="frontend")

# Draft — Text Editor

A lightweight rich-text editor built with HTML, CSS, Vanilla JavaScript, FastAPI and CSV storage.

## Features
- Rich text formatting: bold, italic, underline, strikethrough, text color and highlight
- Paragraph alignment and ordered/unordered lists
- Insert links and images (images are embedded in the document)
- Light and dark themes (theme preference is saved in browser local storage)
- Create, switch, rename, search-ready document list, autosave and delete-ready API
- Export the current document as HTML
- CSV persistence in `data/documents.csv`

## Run on Windows

Open PowerShell in the `text_editor_app` folder:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
python -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000

If PowerShell blocks activation, run this once in that terminal:
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

## Storage
Documents are saved to `data/documents.csv`. The backend uses Python's CSV module and writes through a temporary file before replacing the CSV, reducing the chance of a partially written file.

## API
- `GET /api/health`
- `GET /api/documents`
- `POST /api/documents`
- `GET /api/documents/{id}`
- `PUT /api/documents/{id}`
- `DELETE /api/documents/{id}`

This is a lightweight single-user starter. CSV is suitable for a small local app; for concurrent multi-user usage, migrate to SQLite or PostgreSQL.

"""Turn an uploaded file into a list of {"page": n, "text": str}."""


def _virtual_pages(text, size=3000):
    text = text.strip()
    return [{"page": i // size + 1, "text": text[i:i + size]} for i in range(0, len(text), size)]


def extract_pages(f, name):
    name = name.lower()
    f.seek(0)
    if name.endswith(".pdf"):
        from pypdf import PdfReader
        pages = [{"page": i + 1, "text": (p.extract_text() or "").strip()}
                 for i, p in enumerate(PdfReader(f).pages)]
    elif name.endswith(".docx"):
        import docx
        pages = _virtual_pages("\n".join(p.text for p in docx.Document(f).paragraphs))
    elif name.endswith((".txt", ".md")):
        pages = _virtual_pages(f.read().decode("utf-8", "ignore"))
    else:
        raise ValueError("Unsupported file type. Please upload PDF, DOCX, TXT or MD.")
    pages = [p for p in pages if p["text"]]
    if not pages:
        raise ValueError("No readable text found. Scanned PDFs (images) are not supported yet.")
    return pages

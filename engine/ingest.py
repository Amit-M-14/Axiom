import os
import sys
import uuid
from dotenv import load_dotenv
from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_openai import OpenAIEmbeddings
import chromadb

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

load_dotenv()

CHROMA_PERSIST_DIR = os.path.join(os.path.dirname(__file__), "chroma_db")
COLLECTION_NAME = os.getenv("CHROMA_COLLECTION", "financial_fillings")


def ingest_pdf(pdf_path: str):
    if not os.path.exists(pdf_path):
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    api_key = os.getenv("OPENROUTER_API_KEY") or os.getenv("OPENAI_API_KEY")
    base_url = os.getenv("OPENAI_API_BASE", "https://openrouter.ai/api/v1")
    if not api_key:
        raise ValueError("Missing OPENROUTER_API_KEY or OPENAI_API_KEY in engine/.env")

    # Load the PDF with page number attached
    loader = PyPDFLoader(pdf_path)
    raw_pages = loader.load()
    if not raw_pages:
        raise ValueError(f"No pages found in PDF: {os.path.basename(pdf_path)}")
    print(f"[INGEST]: Loaded {len(raw_pages)} pages from {os.path.basename(pdf_path)}", flush=True)

    # Chunk with overlap to preserve cross-boundary context
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=800,
        chunk_overlap=100,
        length_function=len,
        separators=["\n\n", "\n", " ", ""],
    )
    chunks = [c for c in text_splitter.split_documents(raw_pages) if c.page_content.strip()]
    if not chunks:
        raise ValueError(
            f"No extractable text found in {os.path.basename(pdf_path)} (scanned image PDFs require OCR)."
        )
    print(f"[INGEST]: Split into {len(chunks)} contextual chunks", flush=True)

    # Setup persistent Chroma client
    client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)
    collection = client.get_or_create_collection(
        name=COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"},
    )

    embedding_model = OpenAIEmbeddings(
        api_key=api_key,
        base_url=base_url,
        model="text-embedding-3-small",
    )

    documents_text = [chunk.page_content for chunk in chunks]
    metadatas = [
        {
            "source": os.path.basename(pdf_path),
            "page": chunk.metadata.get("page", 0) + 1,  # 1-indexed for human readability
            "char_count": len(chunk.page_content),
        }
        for chunk in chunks
    ]
    ids = [str(uuid.uuid4()) for _ in chunks]

    embeddings = embedding_model.embed_documents(documents_text)

    # Upsert in batches to stay well within Chroma SQLite parameter limits on large filings
    batch_size = 500
    for start in range(0, len(chunks), batch_size):
        end = start + batch_size
        collection.upsert(
            ids=ids[start:end],
            embeddings=embeddings[start:end],
            documents=documents_text[start:end],
            metadatas=metadatas[start:end],
        )

    print(
        f"[INGEST]: Successfully stored {len(chunks)} vectors in collection '{COLLECTION_NAME}'",
        flush=True,
    )


if __name__ == "__main__":
    if len(sys.argv) > 1:
        try:
            ingest_pdf(sys.argv[1])
        except Exception as exc:
            print(f"[ERROR]: {exc}", file=sys.stderr, flush=True)
            sys.exit(1)
    else:
        print("[ERROR]: No PDF path provided. Usage: python ingest.py <path_to_pdf>", file=sys.stderr, flush=True)
        sys.exit(1)

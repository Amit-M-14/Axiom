import os
import sys
import json
from dotenv import load_dotenv
from openai import OpenAI
from langchain_openai import OpenAIEmbeddings
import chromadb

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

load_dotenv()

CHROMA_PERSIST_DIR = os.path.join(os.path.dirname(__file__), "chroma_db")
COLLECTION_NAME = os.getenv("CHROMA_COLLECTION", "financial_fillings")

api_key = os.getenv("OPENROUTER_API_KEY") or os.getenv("OPENAI_API_KEY")
base_url = os.getenv("OPENAI_API_BASE", "https://openrouter.ai/api/v1")

if not api_key:
    print("[ERROR]: Missing OPENROUTER_API_KEY or OPENAI_API_KEY in engine/.env", file=sys.stderr, flush=True)
    sys.exit(1)

client = OpenAI(
    api_key=api_key,
    base_url=base_url,
)

embedding_model = OpenAIEmbeddings(
    api_key=api_key,
    base_url=base_url,
    model="text-embedding-3-small",
)


def query_rag(user_query: str, top_k: int = 4):
    chroma_client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)
    collection = chroma_client.get_or_create_collection(
        name=COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"},
    )

    if collection.count() == 0:
        return {
            "answer": "Insufficient disclosure in provided filing.",
            "citations": [],
        }

    # 1. Embed query vector
    query_vector = embedding_model.embed_query(user_query)

    # 2. Retrieve nearest chunks from ChromaDB
    n_results = min(top_k, collection.count())
    results = collection.query(
        query_embeddings=[query_vector],
        n_results=n_results,
        include=["documents", "metadatas", "distances"],
    )

    retrieved_docs = results["documents"][0] if results.get("documents") else []
    retrieved_metas = results["metadatas"][0] if results.get("metadatas") else []
    retrieved_distances = results["distances"][0] if results.get("distances") else []

    if not retrieved_docs:
        return {
            "answer": "Insufficient disclosure in provided filing.",
            "citations": [],
        }

    # 3. Format structured context
    context_blocks = []
    for doc, meta in zip(retrieved_docs, retrieved_metas):
        source = meta.get("source", "filing.pdf")
        page = meta.get("page", 1)
        context_blocks.append(f"[Source: {source} | Page: {page}]\n{doc}")

    formatted_context = "\n\n---\n\n".join(context_blocks)

    system_prompt = (
        "You are Axiom, an enterprise financial compliance AI engine.\n"
        "Answer the user query strictly and solely using the provided Context.\n\n"
        "Rules:\n"
        "1. Every claim or balance metric must include an explicit citation: [Source: <filename>, Page: <page_number>].\n"
        "2. If the context does not contain enough information, reply exactly: 'Insufficient disclosure in provided filing.'\n"
        "3. Keep the tone concise, factual, and audit-ready."
    )

    user_content = f"Context:\n{formatted_context}\n\nQuery: {user_query}"

    # 4. Generate audited completion
    response = client.chat.completions.create(
        model="openai/gpt-4o-mini",
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ],
        temperature=0.0,
    )

    citations = []
    for idx, (doc, meta) in enumerate(zip(retrieved_docs, retrieved_metas)):
        dist = retrieved_distances[idx] if idx < len(retrieved_distances) else 0.1
        confidence = round(max(0.0, min(1.0, 1.0 - float(dist))), 4)
        citations.append({**meta, "excerpt": doc, "confidence": confidence})

    return {
        "answer": response.choices[0].message.content,
        "citations": citations,
    }


if __name__ == "__main__":
    query = (
        sys.argv[1]
        if len(sys.argv) > 1
        else "What are the primary operational risks and total net revenues reported in the filing?"
    )
    try:
        output = query_rag(query)
        print("\n--- AXIOM AUDITED ANSWER ---", flush=True)
        print(output["answer"], flush=True)
        print("\n--- RETRIEVED SOURCES ---", flush=True)
        print(json.dumps(output["citations"], indent=2), flush=True)
    except Exception as exc:
        print(f"[ERROR]: {exc}", file=sys.stderr, flush=True)
        sys.exit(1)

"""Tests for the "no RAG" comparison: the same model answering without the documents."""

from __future__ import annotations

import asyncio
from types import SimpleNamespace
from unittest import mock

from serverless.backend import index as backend


def _openai_returning(text: str) -> mock.MagicMock:
    """A stand-in OpenAI client whose chat completion answers with ``text``."""
    client = mock.MagicMock()
    client.chat.completions.create.return_value = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=text))]
    )
    return client


def test_baseline_skips_retrieval_and_returns_no_sources():
    """A baseline question never touches the embeddings or Pinecone, and cites nothing."""
    client = _openai_returning("plain answer")
    with (
        mock.patch.object(backend, "get_openai", return_value=client),
        mock.patch.object(backend, "generate_embedding") as embed,
        mock.patch.object(backend, "query_similar") as search,
    ):
        request = backend.ChatRequest(message="When is the final project due?", baseline=True)
        response = asyncio.run(backend.chat(request))

    embed.assert_not_called()
    search.assert_not_called()
    assert response.answer == "plain answer"
    assert response.sources == []
    assert response.weak_matches is False


def test_baseline_sends_only_the_question_to_the_chosen_model():
    """The model gets the plain prompt and the question: no excerpts, no history, no rules."""
    client = _openai_returning("x")
    with mock.patch.object(backend, "get_openai", return_value=client):
        request = backend.ChatRequest(
            message="What is RAG?",
            baseline=True,
            history=[{"role": "user", "content": "earlier question"}],
            settings=backend.ChatSettings(chat_model="gpt-4o", system_prompt="custom rules"),
        )
        asyncio.run(backend.chat(request))

    call = client.chat.completions.create.call_args.kwargs
    assert call["model"] == "gpt-4o"
    assert call["messages"] == [
        {"role": "system", "content": backend.BASELINE_SYSTEM_PROMPT},
        {"role": "user", "content": "What is RAG?"},
    ]


def test_without_the_flag_chat_still_searches_the_documents():
    """The default stays RAG: leaving ``baseline`` out searches as before."""
    with (
        mock.patch.object(backend, "generate_embedding", return_value=[0.0]) as embed,
        mock.patch.object(backend, "query_similar", return_value=[]) as search,
        mock.patch.object(backend, "generate_answer", return_value="rag answer"),
        mock.patch.object(backend, "generate_baseline_answer") as baseline,
    ):
        response = asyncio.run(backend.chat(backend.ChatRequest(message="q")))

    embed.assert_called_once()
    search.assert_called_once()
    baseline.assert_not_called()
    assert response.answer == "rag answer"

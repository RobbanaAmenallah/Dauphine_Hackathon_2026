"""Typed adapter to the external AI workstream service.

The web application never calls an LLM provider directly and never holds provider
credentials. It calls the AI service over HTTP (live mode) or uses explicitly
labelled local fixtures (demo mode). There is NO silent fallback from live to demo:
live failures are surfaced as `AIServiceError` and mapped to failed / retryable UI states.
"""
from __future__ import annotations

import json
from typing import Protocol

import httpx
from pydantic import BaseModel, ValidationError

from app.config import get_settings
from app.integrations.contracts import (
    AdaptedExercise,
    AnswerExtraction,
    ExtractionResult,
    GenerationRequest,
    Recommendation,
    RecommendationRequest,
    TextSummary,
)


class AIServiceError(Exception):
    def __init__(self, code: str, message: str, retryable: bool = True):
        super().__init__(message)
        self.code, self.message, self.retryable = code, message, retryable


class AIService(Protocol):
    mode: str

    def extract_assignment(self, *, source: bytes | None, source_mime: str | None, correction: bytes | None,
                           correction_mime: str | None, manual_text: str | None, manual_correction: str | None,
                           title_hint: str | None) -> ExtractionResult: ...

    def generate_exercise(self, req: GenerationRequest) -> AdaptedExercise: ...

    def recommend(self, req: RecommendationRequest) -> Recommendation: ...

    def summarize_observations(self, child_ref: str, observations: list[dict], language: str) -> TextSummary: ...

    def weekly_summary(self, child_ref: str, facts: dict, language: str) -> TextSummary: ...

    def extract_answer(self, *, photo: bytes, mime: str, expected_format: str | None) -> AnswerExtraction: ...

    def health(self) -> dict: ...


def _parse(model: type[BaseModel], payload: object):
    try:
        return model.model_validate(payload)
    except ValidationError as e:
        # Malformed AI output is never shown and never treated as success.
        raise AIServiceError("malformed_response", f"Réponse du service IA invalide ({e.error_count()} erreur(s)).") from e


class LiveAIService:
    """HTTP client for the AI workstream service. Paths are documented in docs/api-contracts.md."""

    mode = "live"

    def __init__(self, base_url: str, api_key: str = "", timeout: float = 60.0, transport: httpx.BaseTransport | None = None):
        headers = {"X-Contract-Version": "v1"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        self.client = httpx.Client(base_url=base_url.rstrip("/"), headers=headers, timeout=timeout, transport=transport)

    def _post(self, path: str, *, json_body: dict | None = None, files=None, data=None) -> object:
        try:
            r = self.client.post(path, json=json_body, files=files, data=data)
        except httpx.TimeoutException as e:
            raise AIServiceError("timeout", "Le service IA n'a pas répondu à temps.") from e
        except httpx.HTTPError as e:
            raise AIServiceError("unavailable", "Le service IA est indisponible.") from e
        if r.status_code == 404:
            raise AIServiceError("endpoint_missing", f"Point d'accès IA absent : {path}", retryable=False)
        if r.status_code >= 500:
            raise AIServiceError("upstream_error", f"Erreur du service IA ({r.status_code}).")
        if r.status_code >= 400:
            raise AIServiceError("rejected", f"Requête refusée par le service IA ({r.status_code}).", retryable=False)
        try:
            return r.json()
        except json.JSONDecodeError as e:
            raise AIServiceError("malformed_response", "Réponse du service IA illisible.") from e

    def extract_assignment(self, *, source, source_mime, correction, correction_mime, manual_text, manual_correction, title_hint):
        files = {}
        if source:
            files["source"] = ("source", source, source_mime or "application/octet-stream")
        if correction:
            files["correction"] = ("correction", correction, correction_mime or "application/octet-stream")
        data = {k: v for k, v in {"manual_text": manual_text, "manual_correction": manual_correction, "title_hint": title_hint}.items() if v}
        out = _parse(ExtractionResult, self._post("/v1/extractions", files=files or None, data=data))
        out.provenance = "live"
        return out

    def generate_exercise(self, req):
        out = _parse(AdaptedExercise, self._post("/v1/generations", json_body=req.model_dump()))
        return out

    def recommend(self, req):
        out = _parse(Recommendation, self._post("/v1/recommendations", json_body=req.model_dump()))
        out.provenance = "live"
        return out

    def summarize_observations(self, child_ref, observations, language):
        out = _parse(TextSummary, self._post("/v1/summaries/observations", json_body={"contract_version": "v1", "child_ref": child_ref, "observations": observations, "language": language}))
        out.provenance = "live"
        return out

    def weekly_summary(self, child_ref, facts, language):
        out = _parse(TextSummary, self._post("/v1/summaries/weekly", json_body={"contract_version": "v1", "child_ref": child_ref, "facts": facts, "language": language}))
        out.provenance = "live"
        return out

    def extract_answer(self, *, photo, mime, expected_format):
        out = _parse(AnswerExtraction, self._post("/v1/answer-extractions", files={"photo": ("photo", photo, mime)}, data={"expected_format": expected_format or ""}))
        out.provenance = "live"
        return out

    def health(self):
        try:
            r = self.client.get("/v1/health", timeout=3)
            return {"mode": "live", "reachable": r.status_code == 200, "status_code": r.status_code}
        except httpx.HTTPError:
            return {"mode": "live", "reachable": False}


_service: AIService | None = None


def get_ai_service() -> AIService:
    global _service
    if _service is None:
        s = get_settings()
        if s.ai_mode == "live":
            _service = LiveAIService(s.ai_service_base_url, s.ai_service_api_key, s.ai_service_timeout_s)
        else:
            from app.integrations.demo_fixtures import DemoAIService

            _service = DemoAIService()
    return _service


def set_ai_service(service: AIService | None) -> None:
    global _service
    _service = service

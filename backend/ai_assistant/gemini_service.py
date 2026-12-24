import json
import mimetypes
import re
from django.conf import settings


class GeminiNotConfiguredError(Exception):
    pass


class GeminiAPIError(Exception):
    pass


def is_gemini_configured() -> bool:
    key = (settings.GEMINI_API_KEY or "").strip()
    return bool(key) and key != "your_gemini_api_key"


def _get_client():
    if not is_gemini_configured():
        raise GeminiNotConfiguredError(
            "GEMINI_API_KEY is not configured in backend/.env. Add a valid Google Gemini API key and restart the backend server."
        )
    try:
        from google import genai
    except ImportError as exc:
        raise GeminiAPIError(
            "The google-genai package is not installed in the backend environment."
        ) from exc
    return genai.Client(api_key=settings.GEMINI_API_KEY)


def generate_text(prompt: str, system_instruction: str = "", temperature: float = 0.4) -> str:
    client = _get_client()
    from google.genai import types

    config = types.GenerateContentConfig(
        system_instruction=system_instruction or None,
        temperature=temperature,
    )
    try:
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL or "gemini-3.5-flash-lite",
            contents=prompt,
            config=config,
        )
        text = getattr(response, "text", None)
        if not text:
            raise GeminiAPIError("Gemini returned an empty response.")
        return text.strip()
    except GeminiNotConfiguredError:
        raise
    except Exception as exc:
        raise GeminiAPIError(f"Gemini API error: {exc}") from exc


def _extract_json_object(raw_text: str) -> dict:
    cleaned = raw_text.strip()
    # Strip markdown code fences if present
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end < start:
        raise GeminiAPIError("Could not parse structured JSON from Gemini response.")
    try:
        return json.loads(cleaned[start : end + 1])
    except json.JSONDecodeError as exc:
        raise GeminiAPIError(f"Invalid JSON returned by Gemini: {exc}") from exc


def extract_receipt_data(image_path: str, available_categories: list[str]) -> dict:
    client = _get_client()
    from google.genai import types

    mime_type, _ = mimetypes.guess_type(image_path)
    if not mime_type or not mime_type.startswith("image/"):
        mime_type = "image/jpeg"

    with open(image_path, "rb") as f:
        image_bytes = f.read()

    categories_text = ", ".join(available_categories) if available_categories else "Other Expense"
    prompt = f"""
You are a precise receipt OCR and personal finance extraction engine.
Analyze the attached receipt image and extract the following fields as STRICT JSON (no markdown, no explanation outside JSON).

Allowed categories to choose from: {categories_text}

Return exactly this JSON schema:
{{
  "merchant_name": "string (store or restaurant name, empty string if unreadable)",
  "purchase_date": "YYYY-MM-DD or null if not visible",
  "total_amount": number or null (final total paid, numeric only),
  "currency": "string (e.g. USD, INR, EUR, GBP, or empty string)",
  "suggested_category": "string (pick the closest match from the allowed categories above)",
  "items": [
    {{
      "name": "string",
      "quantity": number,
      "price": number
    }}
  ],
  "notes": "string (brief tax/discount/payment summary if visible)"
}}
""".strip()

    try:
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL or "gemini-3.5-flash-lite",
            contents=[
                types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                prompt,
            ],
            config=types.GenerateContentConfig(
                temperature=0.1,
                response_mime_type="application/json",
            ),
        )
        raw_text = getattr(response, "text", "") or ""
        parsed = _extract_json_object(raw_text)
        return parsed
    except GeminiNotConfiguredError:
        raise
    except GeminiAPIError:
        raise
    except Exception as exc:
        raise GeminiAPIError(f"Failed to analyze receipt with Gemini Vision: {exc}") from exc


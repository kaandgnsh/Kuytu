# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Strict, offline validation for Kuytu's reviewed OCI image catalogue."""

from __future__ import annotations

import re
from datetime import date
from typing import Any

_DIGEST = re.compile(r"^sha256:[0-9a-f]{64}$")
_REPOSITORY = re.compile(r"^[a-z0-9]+(?:[._-][a-z0-9]+)*(?::[0-9]+)?/[a-z0-9]+(?:[._-][a-z0-9]+)*(?:/[a-z0-9]+(?:[._-][a-z0-9]+)*)*$")
_ARCHITECTURES = {"amd64", "arm64"}
_REQUIRED_TEXT = ("id", "name", "upstream", "repository", "publisher", "license", "source_url", "purpose", "provenance")
_LIMITS = {"port": (1, 65535), "size_mb": (1, 10_000), "memory_mb": (64, 4096)}


def validate_catalog_document(document: Any) -> list[dict[str, Any]]:
    """Validate catalogue metadata; no network lookup or trust claim is performed."""
    if not isinstance(document, dict) or document.get("schema_version") != 1:
        raise ValueError("Unsupported lab image catalogue schema.")
    if document.get("policy") != "digest-and-provenance-required":
        raise ValueError("Lab image catalogue policy is missing or unsupported.")
    images = document.get("images")
    if not isinstance(images, list):
        raise ValueError("Lab image catalogue images must be a list.")
    seen: set[str] = set()
    validated: list[dict[str, Any]] = []
    for item in images:
        if not isinstance(item, dict):
            raise ValueError("Each lab image entry must be an object.")
        for field in _REQUIRED_TEXT:
            value = item.get(field)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"Lab image entry requires non-empty {field}.")
        image_id = item["id"]
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,63}", image_id) or image_id in seen:
            raise ValueError("Lab image IDs must be unique lowercase identifiers.")
        seen.add(image_id)
        repository = item["repository"]
        digest = item.get("digest")
        if not _REPOSITORY.fullmatch(repository):
            raise ValueError(f"Invalid immutable image repository for {image_id}.")
        if not isinstance(digest, str) or not _DIGEST.fullmatch(digest):
            raise ValueError(f"Image {image_id} must pin a lowercase sha256 OCI digest.")
        reference = item.get("reference")
        if reference != f"{repository}@{digest}":
            raise ValueError(f"Image {image_id} reference must exactly match repository and digest.")
        architectures = item.get("architectures")
        if not isinstance(architectures, list) or not architectures or not set(architectures) <= _ARCHITECTURES:
            raise ValueError(f"Image {image_id} has unsupported architectures.")
        if not isinstance(item.get("provenance_verified"), bool) or not item["provenance_verified"]:
            raise ValueError(f"Image {image_id} has no verified publisher provenance.")
        if not isinstance(item.get("digest_verified"), bool) or not item["digest_verified"]:
            raise ValueError(f"Image {image_id} has no verified digest record.")
        for field, (low, high) in _LIMITS.items():
            if type(item.get(field)) is not int or not low <= item[field] <= high:
                raise ValueError(f"Image {image_id} needs {field} between {low} and {high}.")
        writable = item.get("writable")
        if not isinstance(writable, list) or not all(
            isinstance(path, str) and re.fullmatch(r"(?:/[A-Za-z0-9_.-]+){2,}", path) and ".." not in path for path in writable
        ):
            raise ValueError(f"Image {image_id} needs a list of writable folders below its application folder.")
        if not item["source_url"].startswith("https://"):
            raise ValueError(f"Image {image_id} source must use HTTPS.")
        try:
            date.fromisoformat(item.get("reviewed_at", ""))
            date.fromisoformat(item.get("verified_at", ""))
        except (TypeError, ValueError) as exc:
            raise ValueError(f"Image {image_id} requires ISO review and verification dates.") from exc
        validated.append({
            "id": image_id,
            "name": item["name"],
            "upstream": item["upstream"],
            "reference": reference,
            "architectures": architectures,
            "publisher": item["publisher"],
            "license": item["license"],
            "purpose": item["purpose"],
            "reviewed_at": item["reviewed_at"],
            "verified_at": item["verified_at"],
            "provenance": item["provenance"],
            "source_url": item["source_url"],
            "writable": writable,
            **{field: item[field] for field in _LIMITS},
        })
    return validated

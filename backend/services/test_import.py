import json

import yaml
from pydantic import ValidationError

from schemas import TestCasesImport


MAX_IMPORT_BYTES = 1_000_000

SUPPORTED_EXTENSIONS = {
    "json",
    "yaml",
    "yml",
}


def parse_test_file(
    filename: str,
    content: bytes,
) -> TestCasesImport:

    if not content:
        raise ValueError("Súbor je prázdny.")

    if len(content) > MAX_IMPORT_BYTES:
        raise ValueError("Súbor nesmie presiahnuť 1 MB.")

    extension = filename.rsplit(".", 1)[-1].lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            "Podporované formáty sú JSON, YAML a YML."
        )

    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ValueError(
            "Súbor musí byť v kódovaní UTF-8."
        )

    try:
        if extension == "json":
            data = json.loads(text)
        else:
            data = yaml.safe_load(text)

    except (ValueError, yaml.YAMLError, RecursionError):
        raise ValueError(
            "Súbor obsahuje neplatnú syntax."
        )

    try:
        return TestCasesImport.model_validate(data)

    except (ValidationError, RecursionError):
        raise ValueError(
            "Súbor nemá správnu štruktúru testov."
        )
"""Make a saveable copy of the bundled official OCA 960 form.

The official form's own instructions say it may be filled in and downloaded.
Its legacy PDF security settings prevent some modern readers from saving changes.
This copies the original pages and interactive fields without those legacy settings;
it does not fill in or alter the authorization's text.
"""

from pathlib import Path

from pypdf import PdfReader, PdfWriter


root = Path(__file__).resolve().parents[1]
source = root / "assets/form-templates/hippa-med.pdf"
destination = root / "assets/form-templates/hipaa-oca-960-saveable.pdf"

reader = PdfReader(source)
if reader.is_encrypted and not reader.decrypt(""):
    raise RuntimeError("The official template could not be opened.")

writer = PdfWriter(clone_from=reader)
with destination.open("wb") as output:
    writer.write(output)

converted = PdfReader(destination)
if converted.is_encrypted or set(converted.get_fields() or {}) != set(reader.get_fields() or {}):
    raise RuntimeError("The saveable copy did not preserve the official form fields.")
if [page.extract_text() for page in converted.pages] != [page.extract_text() for page in reader.pages]:
    raise RuntimeError("The saveable copy did not preserve the official form text.")

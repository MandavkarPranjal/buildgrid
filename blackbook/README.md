# BuildGrid project blackbook

The report follows the supplied **PROJECT FORMAT.docx**: title page, 500–1,000-word abstract, certificate, declaration, contents, table/figure lists, six chapters, references, and appendices. The contents list's Chapter 6 numbering is used; the template's later “Chapter 7” label appears to be a numbering error.

## Deliverables

- **BuildGrid_Blackbook.docx** — editable submission document.
- **BuildGrid_Blackbook.pdf** — paginated reading/printing copy.
- **BuildGrid_Blackbook.md** — editable report source, with the CI sandbox dashboard and lifecycle analysis.
- **assets/** — five original project diagrams and Graphviz sources where applicable.
- **build.py**, **paginate.py**, **requirements.txt** — document generation and pagination tools.
- **pagination.json** — page references from the rendered PDF.

## Before submission

Replace all bracketed personal and institutional fields: student name, enrolment number, degree, stream, discipline, course/semester, academic year, submission date, guide name/designation, and department. The certificate and declaration are unsigned templates for the actual signatories to review. The report does not certify authorship or supervisor approval.

The body uses Times New Roman 12 pt with double spacing; the title page uses 14 pt. Main headings are 14 pt; tables and code use compact formatting for readability. Pages are A4 with a 1.25-inch binding margin on the left and 1-inch remaining margins. Front matter has Roman page numbers with the cover number hidden; Chapter 1 restarts Arabic numbering. The supplied template contains mixed section geometries and does not specify a binding margin; the chosen report layout uses one consistent A4 size. On this Linux machine, the PDF renderer substitutes Liberation Serif for unavailable Times New Roman. Word retains the requested Times New Roman font setting.

Chapter 1 exceeds the required five pages. Findings are bold, Chapter 3 provides five bullet objectives and all requested methodology fields, and Chapter 6 provides fifteen recommendations and ten limitations. References use author/date entries and primary source URLs, including a research preprint. No Wikipedia or unconsulted book references are included.

## Evidence scope

Based on repository revision `2f3782e5047afa4661076a227bfc1146c89db726`, reviewed 5 December 2026. Application test outcomes are attributed to the checked-in verification reports. No fresh application suite, database export, cloud experiment, or user survey was run during report preparation. One historical live Bun execution is described only to the extent recorded in `docs/daytona-setup.md`. Performance and billing measurements are not invented. Diagrams are architecture illustrations, not runtime screenshots.

## Rebuild

Use Python 3.11+ with the packages in `requirements.txt`, Graphviz (`dot`), LibreOffice, and Liberation Sans fonts (used to draw the sequence diagram). A virtual environment keeps generation dependencies out of the application dependency tree.

```bash
python -m venv /tmp/buildgrid-blackbook-venv
/tmp/buildgrid-blackbook-venv/bin/pip install -r blackbook/requirements.txt
/tmp/buildgrid-blackbook-venv/bin/python blackbook/build.py
libreoffice --headless --convert-to pdf --outdir blackbook blackbook/BuildGrid_Blackbook.docx
/tmp/buildgrid-blackbook-venv/bin/python blackbook/paginate.py
/tmp/buildgrid-blackbook-venv/bin/python blackbook/build.py
libreoffice --headless --convert-to pdf --outdir blackbook blackbook/BuildGrid_Blackbook.docx
/tmp/buildgrid-blackbook-venv/bin/python blackbook/paginate.py --check
```

LibreOffice must not already be holding the output open. A separate profile can be supplied with `-env:UserInstallation=file:///tmp/buildgrid-blackbook-lo`. If Java discovery invokes an environment-manager shim, run LibreOffice with `env PATH=/usr/bin:/bin`. Regenerate page references after edits; repeat the pagination/build/export steps until `--check` reports stable references. Markdown contents placeholders are replaced in the Word/PDF outputs. Signatures and personal details should be entered through the Markdown source for reproducible regeneration, or directly in Word for final manual editing.

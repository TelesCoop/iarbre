# ia·rbre LLM connector (MCP) - design

Status: brainstorming outcome, 2026-12-08. Not yet planned.

## Intent

ia·rbre data is consumed today in two ways:

- experts pull it through WFS/WMS and rasters into QGIS or FME;
- non-experts browse carte.iarbre.fr and the dashboard.

The connector is a third, complementary way: people ask questions in natural language about greening, heat and water, in **their own assistant** (Claude, ChatGPT, Le Chat...), through an ia·rbre MCP connector. The assistant answers from ia·rbre data, crossed with IGN reference data, without the user knowing layer names or GIS.

The value is in **data semantics**: every dataset is described well enough that the model can narrow an open question from a non-expert ("where can we put people in the shade at 4pm?") into a precise query, and can say honestly when ia·rbre does not have the data.

Inspiration: [ignfab/geocontext](https://github.com/ignfab/geocontext) (MCP over IGN Géoplateforme, with a search / describe / query tool ladder and an enriched schema catalog) and Cloudflare's [Code Mode](https://blog.cloudflare.com/code-mode/).

## Goals

- One connector URL ("2 in 1"): ia·rbre catalog plus IGN tools passed through from geocontext, so users add a single connector.
- Describe **every** exposed dataset, independently of the questions expected; questions are unknown in advance.
- List explicitly what ia·rbre does **not** have, and which questions that blocks.
- Do the geodata work on the ia·rbre server (PostGIS, rasterio), not in the model and not on the client.
- Return results in three formats (see Outputs).
- Something small enough to test with real users first.

## Non-goals (for now)

- A chat on carte.iarbre.fr or any hosted LLM: users bring their own assistant.
- Reimplementing what IGN / geocontext already offers (geocoding, admin boundaries, cadastre, urbanism).
- New WFS URLs as an output, MCP Apps / interactive map inside the assistant.
- Code Mode (FastMCP `CodeMode` transform). Kept as a later switch: it wraps the same tools without changing them.
- Per-use-case tools. Use cases come as prompt templates, not tools.
- Changes to the WFS/WMS expert channel (django-gisserver stays).

## Anti-goals

- The model invents a number or a dataset: answering a question that needs data we lack (e.g. land ownership) with a guess instead of "not available, here is what I can cross".
- Interpretation thresholds made up by the model or by us: classes and thresholds come from the data producer and are cited.
- Answers too large for the model context (raw geometries, thousands of rows) instead of aggregated results plus a download link.

## Approaches considered

1. **Fork geocontext and move the WFS to GeoServer.** Shared engine and cross-catalog filters for free, but GeoServer migration hits the expert channel (QGIS/FME users, custom WMS view, Matomo tracking #887, CRS84 precision work), geometry work in Node not PostGIS, rasters not covered, and a fast-moving prototype to fork. Rejected.
2. **Fork geocontext, keep django-gisserver, Node tools calling a Django JSON API.** Two stacks, every tool written twice, fork drift. Rejected.
3. **Python MCP server in the Django backend, passing a subset of geocontext tools through.** Chosen: geodata stays in PostGIS/rasterio, rasters covered, expert channel untouched, no fork, single connector.

Within 3, three tool surfaces were considered:

- **A. Generic tools (geocontext-style ladder) over the ia·rbre catalog.** Chosen: fits "describe everything, questions unknown"; simplest.
- B. One tool per use case. Rejected as the base: each new question needs code. May come back as shortcuts on top of A.
- C. A wrapped in Code Mode. Deferred: experimental in FastMCP, harder to explain to test users; can be switched on later.

## Decisions taken

- **Library:** [FastMCP](https://pypi.org/project/fastmcp/) (4.x, built on the official `mcp` 2.x SDK), pinned. Used for: tools, `create_proxy` + `mount(namespace=...)` for geocontext, `ToolTransform` to rewrite passed-through tool descriptions, visibility transform to expose only a subset, prompts for use cases.
- **IGN side:** geocontext's hosted beta instance `https://geollm.beta.ign.fr/geocontext/mcp` for the tests. Self-host its Docker image later if usage grows (a URL change).
- **Location:** new Django app `back/connector/` (not named `mcp`, which would shadow the library). Runs as its own ASGI process (uvicorn) next to gunicorn, sharing Django settings, ORM and `requirements.txt`; one more service in `deploy/backend.yml`.
- **Builds on PR #890** (`refacto/improve-api`): business logic lives in `back/api/services/*.py`; connector tools call services, not views. Work starts after #890 is merged.
- **Source datasets:** the open sources behind plantability that have a direct download URL (`URL_FILES` in `iarbre_data/data_config.py`, 22 datasets: data.grandlyon WFS layers, Agence ORE networks, Cartofriches, LCZ, IGN buildings) are imported **with their attributes** into PostGIS tables of their own. The local GIS files (`DATA_FILES`, 7 datasets: Espaces publics, EVA 2015, SLT, Assainissement, parkings, PMR, auto-partage) are **not** exposed. Today's `Data` table cannot serve this: it keeps only buffered / unioned geometries for the pipeline, without attributes.
- **ia·rbre products exposed:** plantability (tiles, per city / IRIS counts), heat vulnerability, LCZ, Vegestrate, biosphere functional integrity, public buildings, cadastre, networks, and rasters (plantability, vegetation height, PET 2020 / 2090 per hour, shade per hour).

## First version (user tests)

Everything listed in "ia·rbre products exposed" and "Source datasets" above, decided by the user on 2026-12-08:

- **Products:** plantability, heat vulnerability, LCZ, Vegestrate, biosphere functional integrity, public buildings, networks, City, Iris, Cadastre; rasters plantability, vegetation height, PET 2020 / 2090 and shade per hour.
- **Sources:** the 22 `URL_FILES` sources, imported with attributes. Their catalog entries are largely generated from the publisher's metadata (see Catalog), which keeps the cost low.
- **Catalog:** entries for all of the above, plus the full "not available" list.
- **IGN passthrough** and **the three outputs**.

## Catalog (the semantic layer)

Single source: the per-dataset methodology markdown in `docs/methodology/*.md` (published with mkdocs). Each file gets a machine-readable header block; prose stays for humans. One entry per dataset, products and imported sources alike. Content per entry:

- identifier, title, what it represents, producer, licence, date / vintage, spatial resolution, coverage;
- kind (vector table or raster, per hour or not) and how to query it;
- fields with unit and meaning; for coded values, each value and its meaning;
- interpretation classes from the producer, cited. Example: PET comfort classes, today in `front/src/utils/pet.ts` ("23 - 29 °C - Légèrement chaud / Léger stress thermique"...);
- known limits (e.g. EVA vs Vegestrate edge issues, LCZ is not an urban heat island study);
- related datasets and typical crossings.

Methodology files do not exist yet for every exposed dataset (notably PET, shade, networks, public buildings, vegetation height, imported sources); writing them is part of the work. Existing ones (plantability, vulnerability, LCZ, plantability x vulnerability, biosphere functional integrity, Vegestrate, EVA vs Vegestrate) get the header block added.

**Authoring:** Claude drafts every entry, the user reviews before user tests. Anything not traceable to a source document is marked "à vérifier", never filled with a guess. Sources per dataset:

- **PET and shade:** [TelesCoop/solweig-gpu](https://github.com/TelesCoop/solweig-gpu), the code that generated them. Its README gives the PET classes used for `PET_index` (Matzarakis & Mayer, 9 classes from "< 4 °C stress froid extrême" to "> 41 °C stress chaud extrême", index 0 = no data, thresholds in `solweig_lyon/pet.py` `PET_BINS`), the 1 m resolution, one band per hour, and the inputs. Also `front/src/components/contextData/PetDescription.vue` and the CETHIL study it cites.
- **data.grandlyon sources** (16 of the 22): generated from the publisher. Field names and types come from WFS `DescribeFeatureType` (checked on `fpcpont`: names and types only, no descriptions). Titles, field descriptions, licence and date come from data.grandlyon's dataset metadata; the exact endpoint is left to the builder (the GeoNetwork CSW / API paths tried returned 404).
- **Other sources** (Agence ORE networks x3, Cartofriches, IGN buildings, LCZ on data.gouv): from each publisher's documentation, drafted by hand.
- **Products:** existing `docs/methodology/*.md` (biosphere functional integrity: `docs/methodology/biosphere_functional_integrity.md`) and the front's descriptions.

**Not available** entries live in the same catalog, each with: what it is, which questions it blocks, where it might exist (marked unverified). Initial list:

- Métropole land ownership (parcels owned by the Métropole, public domain);
- Espaces Naturels Sensibles (ENS);
- compensation (mesures compensatoires) sites;
- managers' internal datasets (e.g. management of green spaces);
- Espaces publics (not yet released);
- the other local-file sources above;
- private data in general.

`search_datasets` returns not-available entries alongside available ones, so the model meets the gap at search time.

**Use cases** from https://iarbre.fr/usages/ are written as MCP prompts (question templates that steer the model toward the right datasets), not as tools.

**DRY follow-up (not blocking):** PET classes should eventually move from `front/src/utils/pet.ts` into the catalog, with the front reading them from there.

## Tools

ia·rbre tools:

- `search_datasets(query)`: keyword search over the catalog, including not-available entries.
- `describe_dataset(id, city?)`: full catalog entry, plus the distinct values actually present in each coded field, optionally restricted to one commune.
- `query_features(dataset, where?, spatial?, raster_condition?, output)`: attribute filters, a spatial filter and an optional raster condition, all evaluated server-side. `output` is a count, a short list (capped) or aggregates (sum of areas, group-by). Geometry is never returned inline.
- `raster_stats(raster, hour?, at)`: values of a raster at a point or summarised over shapes (a commune, a selection).
- `map_link(...)`: a carte.iarbre.fr URL (see Outputs).
- `export(...)`: a download link for a selection (see Outputs).

**Server-side crossing** ("internal tool calling"): a spatial filter can reference an ia·rbre feature (City by INSEE code, Iris, Cadastre parcel, any catalog row), an IGN feature, or a selection; the server fetches the reference geometry itself and intersects in PostGIS. Local tables are preferred (City, Iris and Cadastre already cover the Métropole); IGN WFS GetFeature is only used for IGN features with no local equivalent. *(Claude's call, to review.)* A raster condition (e.g. PET hour 16 below a class bound) is evaluated with rasterio over the selected shapes. The model passes identifiers, never geometries.

**Selections are stateless** *(Claude's call, to review)*: a selection is a query definition (dataset + filters), not stored results. The model passes it again to reference it; `export` signs the definition into the download link and the server recomputes it on download (same idea as geocontext's encrypted proxy token). No server-side session state, works across processes.

**Server-side guards.** A rule written in a prompt is only a request; a check on the server is a guarantee. Before any count:

- `where` values are checked against the values present in the table; an unknown value is rejected with the closest existing ones, never counted as 0.
- Commune names are resolved to INSEE codes by the server (`City`); the model's code is not trusted as is.
- `raster_stats` and raster conditions require a spatial scope (commune, IRIS, selection); no zonal statistics over the whole Métropole.

**Zero results are explained.** When `query_features` returns 0, the server recounts with each filter removed in turn and reports which filter blocks, so a real zero is told apart from an over-constrained query.

IGN tools passed through from geocontext, namespaced: geocode, adminexpress, cadastre, urbanisme (exact subset to settle on the live tool list). Their descriptions are rewritten where useful to point toward ia·rbre use.

Errors follow geocontext's pattern: French message that tells the model what to call next.

## Outputs

1. **Structured answer** in the conversation: numbers, short tables, with the datasets and vintages used.
2. **Map link** to carte.iarbre.fr. The map shows **one layer at a time** (layers cannot be combined), so a link targets a single data type, centred and zoomed. The front already routes `/{dataType}/{zoom}/{lat}/{lng}`; `ShortLink` exists if a short URL is wanted. *(Claude's call, to review)* No front change in this work: PET/shade hour and year are not in the map URL (`front/src/utils/mapUrlState.ts`), so links open on the default hour (`DEFAULT_HOUR`) and year, and the answer states which hour the map shows when it differs from the question.
3. **Download link** (GeoJSON, GPKG or CSV) for a selection, served by Django, signed and short-lived. This is the path for experts who cross the result with their own internal data in QGIS (as in usage 11, the wooded areas atlas).

## Constraints

- Public data only; no user accounts. Rate limiting follows PR #890's throttling.
- Responses stay small: aggregate on the server, cap lists, push large results to the download link.
- No database credentials or raw SQL exposed to the model.
- Media stays lean: export files go to a temporary location, not `media/` (which is backed up to S3).
- Comments and style follow the repo conventions (no inline comments, docstrings welcome).

## Evaluation questions

Kept as test cases for whether the catalog and tools are enough:

1. "Find in the public domain spots > 20 m² with a decent thermal comfort at 4pm." Expected today: PET hour 16 is available, but the public-domain layer (Espaces publics) is not; the answer says so and offers what can be crossed.
2. The wooded areas email: "identify wooded areas on Métropole parcels or public domain, excluding ENS and compensation sites, per city". Expected: Vegestrate trees available, ownership / ENS / compensation not available; offers the wooded areas per city as a download to cross internally.
3. Further questions drawn from the 13 usages on https://iarbre.fr/usages/.

## Later (not v1)

Ideas from a land-search MCP built the same way (warehouse + business criteria + server-side guards), kept for after the user tests:

- **Business criteria catalog** above the datasets: named criteria ("ombre à 16h", "confort thermique correct") mapped to a filter on a dataset with the producer's threshold, cited. The model picks a criterion instead of composing raw filters. Still question-independent.
- **Per-parcel precomputed attributes** (mean plantability, canopy share, PET summary per hour) on Cadastre, so crossings over the whole Métropole stay fast.
- **Map driven by the server**: the map link encodes the selection actually counted (filters, parcels), not only a layer and a view. Needs front changes; MCP Apps map is the further step.

## Left to the builder

- Header block format in the methodology files, and how the catalog is loaded and indexed for search.
- Exact tool argument schemas, list caps and aggregate shapes.
- Table design and import command for the source datasets (reusing `URL_FILES` download code).
- Signing and expiry of download links; temporary storage location.
- Which geocontext tools to pass through, after reading its live tool list.
- uvicorn service definition in deploy.
- Test strategy (Django `TestCase` on services and tools; the evaluation questions as a manual script against a real assistant).

## Calls Claude made (to review)

- **Source tables sit beside the pipeline import** (`c03_import_data` and the `Data` table are untouched). Own import command, run on demand; the vintage of each source is recorded in its catalog entry so a gap with what plantability used is visible.
## Checked by the user (2026-12-08)

- Licences of the 22 URL sources allow download through the connector: all sources are exportable.
- IGN's beta geocontext instance may be used for tests with a few users. Self-hosting stays out of scope for now.

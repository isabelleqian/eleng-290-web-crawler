# Scripts

Active utilities:
- `build_policy_preview.py` (+ `policy_preview/`): Builds the Policy Database preview and overview integration (imported by `news_importer/generate_infographics.py`).

*(For the news corpus build & shared JS bundles, run `python -m news_importer.build_site`.)*
- `embed_offline_database_fallbacks.py`: Embeds JSON fallbacks into policy/law HTML pages for `file://` viewing.
- `link_validator.py`: Validates external URLs in the news corpus.

Historical / superseded one-off migration scripts are kept in `archive/` for provenance.

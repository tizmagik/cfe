# CFE preview archive

`cfe-qa-preview-2026-12-20.sql.gz` is the complete SQL export of the retired preview-only D1 database. It contains the public SUSCopts collection (2,545 entries, 906 topics) and two fictional example Q&A records, not production flyers or login sessions. Restored into SQLite and verified with `PRAGMA integrity_check`.

SHA-256: `9540a0c4597c9ace78dab06bafde57bd79dd13aadae593dd07f67cbb5a6ce9fb`.

Restore to a new local database (never production): `gzip -dc backups/cfe-qa-preview-2026-12-20.sql.gz | sqlite3 restored-preview.sqlite`.

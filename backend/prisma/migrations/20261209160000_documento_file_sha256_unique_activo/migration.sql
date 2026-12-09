-- ---------------------------------------------------------------------------
-- Decision A (odd/decisiones-abiertas.md, "Unicidad de sha256"): enforce
-- uniqueness of sha256 only for active (non-deleted) document files.
--
-- A plain @unique on sha256 would block re-uploads after a logical delete,
-- because the row (and its hash) remains until the 30-day purge. A partial
-- unique index scoped to active files allows the same hash to be reused once
-- the previous file is marked as deleted.
--
-- This is a raw SQL index because Prisma schema cannot express a partial index
-- predicate, and PostgreSQL does not allow subqueries in index predicates
-- (so we cannot write "WHERE documentoId NOT IN (SELECT id FROM Document ...)").
-- The service keeps DocumentFile.documentoEliminado in sync with
-- Document.estado = ELIMINADO within the same transaction (and reverses it on
-- restore), which makes the predicate expressible and index-enforced.
-- ---------------------------------------------------------------------------

CREATE UNIQUE INDEX "DocumentFile_sha256_activo_key" ON "DocumentFile" ("sha256") WHERE NOT "documentoEliminado";

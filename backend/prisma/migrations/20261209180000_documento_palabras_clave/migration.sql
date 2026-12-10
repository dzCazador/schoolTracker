-- Add manual keywords to documents. Indexed via searchText; no separate GIN needed.
ALTER TABLE "Document" ADD COLUMN "palabrasClave" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

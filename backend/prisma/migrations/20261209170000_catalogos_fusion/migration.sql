-- Add fusion markers for catalog merge (T-04). Hand-written; apply with `prisma migrate deploy`.
ALTER TABLE "Subject" ADD COLUMN "fusionadaEnId" TEXT;
ALTER TABLE "Teacher" ADD COLUMN "fusionadaEnId" TEXT;

CREATE INDEX "Subject_fusionadaEnId_idx" ON "Subject"("fusionadaEnId");
CREATE INDEX "Teacher_fusionadaEnId_idx" ON "Teacher"("fusionadaEnId");

ALTER TABLE "Subject"
  ADD CONSTRAINT "Subject_fusionadaEnId_fkey"
  FOREIGN KEY ("fusionadaEnId") REFERENCES "Subject"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Teacher"
  ADD CONSTRAINT "Teacher_fusionadaEnId_fkey"
  FOREIGN KEY ("fusionadaEnId") REFERENCES "Teacher"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

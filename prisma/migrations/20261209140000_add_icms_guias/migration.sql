CREATE TABLE "icms_guias" (
  "id" TEXT NOT NULL,
  "codigoBarras" TEXT NOT NULL,
  "contribuinte" TEXT NOT NULL,
  "destinatario" TEXT NOT NULL DEFAULT '',
  "referencia" TEXT NOT NULL DEFAULT '',
  "periodo" TEXT NOT NULL DEFAULT '',
  "vencimento" DATE NOT NULL,
  "codigoReceita" TEXT NOT NULL DEFAULT '',
  "documentos" TEXT NOT NULL DEFAULT '',
  "valorCentavos" INTEGER NOT NULL CHECK ("valorCentavos" > 0),
  "arquivoNome" TEXT NOT NULL,
  "pdfUrl" TEXT NOT NULL,
  "pago" BOOLEAN NOT NULL DEFAULT FALSE,
  "pagoEm" TIMESTAMP(3),
  "pagoPor" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "icms_guias_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "icms_guias_status_check" CHECK (("pago" AND "pagoEm" IS NOT NULL AND "pagoPor" IS NOT NULL) OR (NOT "pago" AND "pagoEm" IS NULL AND "pagoPor" IS NULL))
);
CREATE UNIQUE INDEX "icms_guias_codigoBarras_key" ON "icms_guias"("codigoBarras");
CREATE INDEX "icms_guias_vencimento_idx" ON "icms_guias"("vencimento");
CREATE INDEX "icms_guias_pago_idx" ON "icms_guias"("pago");

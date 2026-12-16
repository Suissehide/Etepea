-- Champ de fiche obligatoire : les champs existants ne le sont pas.
ALTER TABLE "ServiceFieldDefinition" ADD COLUMN "required" BOOLEAN NOT NULL DEFAULT false;

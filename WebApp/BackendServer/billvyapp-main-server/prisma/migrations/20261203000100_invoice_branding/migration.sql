ALTER TABLE `bills` ADD COLUMN `invoiceBranding` JSON NULL;
CREATE TABLE `invoice_logos` (`ownerKey` VARCHAR(64) NOT NULL, `png` MEDIUMBLOB NOT NULL, `updatedAt` DATETIME(3) NOT NULL, PRIMARY KEY (`ownerKey`)) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `email_outbox` ADD COLUMN `invoicePdf` MEDIUMBLOB NULL, ADD COLUMN `invoiceFileName` VARCHAR(100) NULL;

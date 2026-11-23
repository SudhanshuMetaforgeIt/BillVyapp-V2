-- MySQL unique indexes permit multiple NULL values while retaining email uniqueness.
ALTER TABLE `users` MODIFY COLUMN `email` VARCHAR(191) NULL;

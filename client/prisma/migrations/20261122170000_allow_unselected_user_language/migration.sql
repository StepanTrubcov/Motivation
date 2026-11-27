-- Keep existing language choices, but leave new accounts unset until the user chooses.
ALTER TABLE "User" ALTER COLUMN "language" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "language" DROP NOT NULL;

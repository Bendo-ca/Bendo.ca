# Bendo.ca Workspace Environment & Startup Config

## Permanent Configuration Details
- **Project Path**: `C:\xampp\htdocs\Bendo.ca`
- **Database Engine**: XAMPP MySQL / MariaDB
- **Database Name**: `bendo_db`
- **MySQL Host & Port**: `127.0.0.1:3307`
- **MySQL User**: `root`
- **MySQL Password**: (dans `.env.local`, jamais dans le dépôt)
- **Database Connection URL**: `mysql://root:<mot-de-passe>@127.0.0.1:3307/bendo_db`
- **Env File**: `.env.local`
- **Prisma 7 Config File**: `prisma.config.mjs`

## Tomorrow's Quick Startup Checklist
1. Open XAMPP Control Panel and start **MySQL** and **Apache** (if needed).
2. Open VS Code in `C:\xampp\htdocs\Bendo.ca`.
3. Verify dev server: `npm run dev` (runs Turbopack on `http://localhost:3000`).
4. If schema changes occur: `npx prisma db push`.

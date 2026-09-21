const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

async function seedDemoData() {
  try {
    console.log("Seeding demo data into MySQL bendo_db...");
    const connection = await mysql.createConnection({
      host: 'localhost',
      port: 3306,
      user: 'root',
      password: '',
      database: 'bendo_db'
    });

    const hashedPassword = bcrypt.hashSync('Password123!', 12);
    const now = new Date();

    // 1. Create Landlord Admin User
    const landlordId = 'usr_landlord_001';
    await connection.execute(`
      INSERT INTO users (
        id, name, email, avatar, role, isActive, isLocked,
        tenantStatus, firstName, lastName, phone, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE name=VALUES(name), role=VALUES(role), isActive=VALUES(isActive)
    `, [
      landlordId, 'Landlord Admin', 'landlord@bendo.ca', null, 'ADMIN', 1, 0,
      'approved', 'Landlord', 'Admin', '+15145550101', now, now
    ]);

    await connection.execute(`
      INSERT INTO accounts (
        id, userId, accountId, providerId, password, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE password=VALUES(password), updatedAt=VALUES(updatedAt)
    `, [landlordId, landlordId, landlordId, 'credential', hashedPassword, now, now]);

    // 2. Create Tenant User
    const tenantId = 'usr_tenant_001';
    await connection.execute(`
      INSERT INTO users (
        id, name, email, avatar, role, isActive, isLocked,
        tenantStatus, firstName, lastName, phone, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE name=VALUES(name), role=VALUES(role), isActive=VALUES(isActive)
    `, [
      tenantId, 'Jean Dupont', 'tenant@bendo.ca', null, 'TENANT', 1, 0,
      'application_submitted', 'Jean', 'Dupont', '+15145550102', now, now
    ]);

    await connection.execute(`
      INSERT INTO accounts (
        id, userId, accountId, providerId, password, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE password=VALUES(password), updatedAt=VALUES(updatedAt)
    `, [tenantId, tenantId, tenantId, 'credential', hashedPassword, now, now]);

    // 3. Create Demo Properties
    const prop1Id = 'prop_silverwood_001';
    await connection.execute(`
      INSERT INTO properties (
        id, name, description, type, address, city, state, postalCode, country,
        status, ownerId, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE name=VALUES(name), status=VALUES(status)
    `, [
      prop1Id, 'Silverwood Manor', 'Residence luxueuse en plein centre-ville', 'APARTMENT',
      '123 Rue Sherbrooke Ouest', 'Montréal', 'QC', 'H3A 1B2', 'Canada',
      'AVAILABLE', landlordId, now, now
    ]);

    const prop2Id = 'prop_skyline_002';
    await connection.execute(`
      INSERT INTO properties (
        id, name, description, type, address, city, state, postalCode, country,
        status, ownerId, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE name=VALUES(name), status=VALUES(status)
    `, [
      prop2Id, 'Skyline Terrace', 'Complexe moderne avec vue panoramique', 'MULTI_FAMILY',
      '456 Boulevard Chomedey', 'Laval', 'QC', 'H7T 2T3', 'Canada',
      'AVAILABLE', landlordId, now, now
    ]);

    await connection.end();
    console.log("==================================================================");
    console.log("🎉 SEED REUSSI AVEC SUCCES DANS LA BASE MYSQL `bendo_db` !");
    console.log("==================================================================");
    console.log("🔑 Compte Administrateur / Propriétaire :");
    console.log("   • Email    : landlord@bendo.ca");
    console.log("   • Password : Password123!");
    console.log("   • Role     : ADMIN / LANDLORD");
    console.log("------------------------------------------------------------------");
    console.log("🔑 Compte Locataire / Candidat :");
    console.log("   • Email    : tenant@bendo.ca");
    console.log("   • Password : Password123!");
    console.log("   • Role     : TENANT (Candidature soumise)");
    console.log("==================================================================");
  } catch (err) {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  }
}

seedDemoData();

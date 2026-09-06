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

    // 4. Create Demo Unit
    const unit1Id = 'unit_101';
    await connection.execute(`
      INSERT INTO units (
        id, propertyId, unitNumber, bedrooms, bathrooms, squareFootage,
        rentAmount, securityDeposit, status, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE rentAmount=VALUES(rentAmount), status=VALUES(status)
    `, [
      unit1Id, prop1Id, '101', 2, 1, 850,
      1450.00, 1450.00, 'OCCUPIED', now, now
    ]);

    // 4b. Create Demo Tenant Profile
    await connection.execute(`
      INSERT INTO tenants (
        id, userId, unitId, emergencyContact, notes, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE unitId=VALUES(unitId), emergencyContact=VALUES(emergencyContact)
    `, [
      tenantId, tenantId, unit1Id, '+15145550199', 'Profil locataire actif', now, now
    ]);

    // 5. Create Demo Lease for Tenant
    const lease1Id = 'lease_001';
    const startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endDate = new Date(now.getFullYear() + 1, now.getMonth() - 1, 1);
    await connection.execute(`
      INSERT INTO leases (
        id, propertyId, unitId, tenantId, startDate, endDate,
        rentAmount, securityDeposit, status, terms, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE status=VALUES(status), rentAmount=VALUES(rentAmount)
    `, [
      lease1Id, prop1Id, unit1Id, tenantId, startDate, endDate,
      1450.00, 1450.00, 'ACTIVE', 'Bail standard résidentiel de 12 mois.', now, now
    ]);

    // 6. Create Paid Invoice from previous month
    const inv0Id = 'inv_000_paid';
    const prevDueDate = new Date(now.getFullYear(), now.getMonth(), 1);
    await connection.execute(`
      INSERT INTO invoices (
        id, leaseId, tenantId, propertyId, unitId, amount, totalAmount, amountPaid,
        balanceRemaining, dueDate, paidDate, status, description, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE status=VALUES(status), amountPaid=VALUES(amountPaid)
    `, [
      inv0Id, lease1Id, tenantId, prop1Id, unit1Id, 1450.00, 1450.00, 1450.00,
      0.00, prevDueDate, prevDueDate, 'PAID', 'Loyer mois précédent - Unité 101', now, now
    ]);

    // Create matching payment for the paid invoice
    const pay0Id = 'pay_000_paid';
    await connection.execute(`
      INSERT INTO payments (
        id, invoiceId, tenantId, propertyId, leaseId, amount, paymentMethod,
        status, transactionId, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE status=VALUES(status), amount=VALUES(amount)
    `, [
      pay0Id, inv0Id, tenantId, prop1Id, lease1Id, 1450.00, 'INTERAC',
      'COMPLETED', 'TXN_DEMO_001', prevDueDate, prevDueDate
    ]);

    // 7. Create Current Pending Invoice to Pay
    const inv1Id = 'inv_001_pending';
    const nextDueDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    await connection.execute(`
      INSERT INTO invoices (
        id, leaseId, tenantId, propertyId, unitId, amount, totalAmount, amountPaid,
        balanceRemaining, dueDate, status, description, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE status=VALUES(status), balanceRemaining=VALUES(balanceRemaining)
    `, [
      inv1Id, lease1Id, tenantId, prop1Id, unit1Id, 1450.00, 1450.00, 0.00,
      1450.00, nextDueDate, 'PENDING', 'Loyer mensuel courant - Unité 101', now, now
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

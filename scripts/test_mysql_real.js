const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log("Connecting to MySQL via Prisma Client...");
  try {
    const userCount = await prisma.user.count();
    console.log(`Current users in MySQL 'users' table: ${userCount}`);

    const propertiesCount = await prisma.property.count();
    console.log(`Current properties in MySQL 'properties' table: ${propertiesCount}`);

    console.log("MySQL connection successful!");
  } catch (error) {
    console.error("MySQL connection error:", error.message);
  } finally {
    await prisma.$disconnect();
  }
}

main();

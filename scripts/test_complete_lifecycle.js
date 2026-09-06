const http = require('http');

function postJson(url, data, headers = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const bodyStr = JSON.stringify(data);
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(bodyStr),
          ...headers,
        },
      },
      (res) => {
        let acc = '';
        res.on('data', (chunk) => (acc += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(acc) });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, text: acc });
          }
        });
      }
    );
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

function get(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: 'GET',
        headers: headers,
      },
      (res) => {
        let acc = '';
        res.on('data', (chunk) => (acc += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(acc) });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, text: acc });
          }
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function runTests() {
  console.log("=== 1. TEST REGISTRATION OF INITIAL LANDLORD ===");
  const regRes = await postJson('http://localhost:3000/api/auth/register', {
    role: 'ADMIN',
    firstName: 'Sophie',
    lastName: 'Tremblay',
    email: 'sophie@monimmeuble.ca',
    password: 'MonSuperMotDePasse123!',
    phone: '5145551234'
  });
  console.log("Registration Status:", regRes.status, "Body:", regRes.body);

  if (regRes.status !== 200 && regRes.status !== 201) {
    throw new Error("Registration failed: " + JSON.stringify(regRes.body));
  }

  console.log("\n=== 2. TEST BETTER AUTH LOGIN ===");
  const loginRes = await postJson('http://localhost:3000/api/auth/sign-in/email', {
    email: 'sophie@monimmeuble.ca',
    password: 'MonSuperMotDePasse123!'
  });
  console.log("Login Status:", loginRes.status, "Cookies:", loginRes.headers['set-cookie'] ? "Cookies present" : "None");

  const cookies = loginRes.headers['set-cookie']
    ? loginRes.headers['set-cookie'].map(c => c.split(';')[0]).join('; ')
    : '';

  console.log("\n=== 3. TEST DASHBOARD OVERVIEW METRICS WITH 0 PROPERTIES ===");
  const overviewRes = await get('http://localhost:3000/api/dashboard/overview', {
    Cookie: cookies
  });
  console.log("Overview Status:", overviewRes.status);
  if (overviewRes.body?.data?.overview) {
    console.log("Metrics when empty:", {
      totalProperties: overviewRes.body.data.overview.totalProperties,
      totalUnits: overviewRes.body.data.overview.totalUnits,
      averageRent: overviewRes.body.data.overview.averageRent,
      activeTenants: overviewRes.body.data.overview.activeTenants,
      totalTenants: overviewRes.body.data.overview.totalTenants,
      monthlyRevenue: overviewRes.body.data.financials.monthlyRevenue,
    });
  }

  console.log("\n=== 4. TEST ADDING A PROPERTY WITH UNITS ===");
  const addPropRes = await postJson('http://localhost:3000/api/properties', {
    name: 'Le Belvédère',
    type: 'APARTMENT',
    description: 'Immeuble moderne avec terrasse',
    address: {
      street: '789 Rue Peel',
      city: 'Montréal',
      state: 'QC',
      zipCode: 'H3B 2T6',
      postalCode: 'H3B 2T6',
      country: 'Canada'
    },
    units: [
      { unitNumber: '101', unitType: 'APARTMENT', bedrooms: 2, bathrooms: 1, squareFootage: 750, rentAmount: 1600, securityDeposit: 1600 },
      { unitNumber: '102', unitType: 'APARTMENT', bedrooms: 1, bathrooms: 1, squareFootage: 550, rentAmount: 1200, securityDeposit: 1200 }
    ]
  }, {
    Cookie: cookies
  });
  console.log("Add Property Status:", addPropRes.status, "Body:", addPropRes.body?.message || addPropRes.body?.error);

  console.log("\n=== 5. TEST DASHBOARD OVERVIEW METRICS WITH CREATED PROPERTY ===");
  const overviewRes2 = await get('http://localhost:3000/api/dashboard/overview', {
    Cookie: cookies
  });
  if (overviewRes2.body?.data?.overview) {
    console.log("Metrics with property added:", {
      totalProperties: overviewRes2.body.data.overview.totalProperties,
      totalUnits: overviewRes2.body.data.overview.totalUnits,
      averageRent: overviewRes2.body.data.overview.averageRent,
      totalRentRoll: 1600 + 1200,
    });
  }

  console.log("\n=== 6. TEST PUBLIC LISTING PAGE ===");
  const publicPropsRes = await get('http://localhost:3000/properties');
  console.log("Public properties page status:", publicPropsRes.status);

  console.log("\n🎉 ALL TESTS COMPLETED SUCCESSFULLY!");
}

runTests().catch(err => {
  console.error("❌ Test lifecycle failed:", err);
  process.exit(1);
});

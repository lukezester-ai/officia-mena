require('dotenv').config();
const postgres = require('postgres');

const connectionString = process.env.STORAGE_POSTGRES_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL;
if (!connectionString) {
  console.error('Set STORAGE_POSTGRES_URL, POSTGRES_URL or DATABASE_URL to the same connection string used by the application.');
  process.exit(2);
}

const sql = postgres(connectionString, { max: 1, connect_timeout: 10, idle_timeout: 1 });
(async () => {
  try {
    const [role] = await sql`select current_user as role, r.rolsuper as superuser, r.rolbypassrls as bypass_rls
      from pg_roles r where r.rolname = current_user`;
    console.log(`Application database role: ${role.role}`);
    console.log(`SUPERUSER: ${role.superuser ? 'yes' : 'no'}; BYPASSRLS: ${role.bypass_rls ? 'yes' : 'no'}`);
    if (role.superuser || role.bypass_rls) {
      console.error('Unsafe for tenant isolation tests: this database role bypasses row-level security.');
      process.exitCode = 1;
    } else {
      console.log('Role is subject to row-level security. FORCE ROW LEVEL SECURITY also constrains table owners.');
    }
  } catch (error) {
    console.error(`Could not inspect the application database role: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await sql.end({ timeout: 2 });
  }
})();

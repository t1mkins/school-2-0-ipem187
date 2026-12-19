// One atomic SQL Editor script for a new, empty Supabase project.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function setupSQL() {
  const files = ['20261218000100_editorial.sql', '20261218000200_staff_news.sql'];
  const parts = files.map(file => {
    const sql = readFileSync(join(__dirname, '../supabase/migrations', file), 'utf8');
    if (!/^begin;$/m.test(sql) || !/commit;\s*$/.test(sql)) throw new Error(file);
    return sql.replace(/^begin;$/m, '').replace(/commit;\s*$/, '');
  });
  return [
    '-- IPEM 187 | New Supabase project only. Run once as the project owner.',
    'begin;', ...parts, 'commit;',
    "select 'IPEM 187' as project, 'schema ready' as result;", ''
  ].join('\n');
}
module.exports = setupSQL;
if (require.main === module) process.stdout.write(setupSQL());

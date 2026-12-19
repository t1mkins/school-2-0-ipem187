// One atomic SQL Editor script for a new, empty Supabase project.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function setupSQL() {
  const files = ['20261218000100_editorial.sql', '20261218000200_staff_news.sql',
    '20261218000300_delete_news.sql', '20261218000400_staff_roles.sql'];
  const parts = files.map(file => {
    const sql = readFileSync(join(__dirname, '../supabase/migrations', file), 'utf8');
    const transaction = sql.match(/^begin;\s*([\s\S]+?)^commit;$/m);
    if (!transaction) throw new Error(file);
    return transaction[1];
  });
  return [
    '-- IPEM 187 | New Supabase project only. Run once as the project owner.',
    'begin;', ...parts, 'commit;',
    "select 'IPEM 187' as project, 'schema ready' as result;", ''
  ].join('\n');
}
module.exports = setupSQL;
if (require.main === module) process.stdout.write(setupSQL());

import mysql from 'mysql2/promise';
import { buildMonthlyOrderSummarySql } from '../server/monthlyOrderSummarySql';

// Explicit read-only connection only. Never run migrations or ANALYZE here.
const url = process.env.HOC_EXPLAIN_DATABASE_URL;
if (!url) throw new Error('Set HOC_EXPLAIN_DATABASE_URL to a read-only database connection.');
const connection = await mysql.createConnection(url);
try {
  for (const scope of ['accounting', 'store', 'all']) {
    const [rows] = await connection.query('EXPLAIN ' + buildMonthlyOrderSummarySql(scope));
    console.info(JSON.stringify({ scope, plan: rows }));
  }
} finally {
  await connection.end();
}

# Monthly summary read-only EXPLAIN

The production phpMyAdmin console was used for EXPLAIN SELECT only on 2026-12-15.
The queries used the monthly summary projection and equivalent accounting,
store and unfiltered predicates. No DDL or data changes were executed.

| Scope | Access type | Possible keys | Key | Estimated rows | Extra |
| --- | --- | --- | --- | --- | --- |
| Accounting | ALL | NULL | NULL | 607 | Using where; Using filesort |
| Store | ALL | NULL | NULL | 607 | Using where; Using filesort |
| All | ALL | NULL | NULL | 607 | Using where; Using filesort |

These are optimizer estimates, not measured execution time or proof that a
particular index improves the query. Test candidate generated columns and
indexes against a staging copy before requesting owner approval for DDL.
The application continues to use the existing predicates. The optional
`npm run explain:monthly-summary` script requires an explicitly supplied
read-only connection URL and never runs migrations.

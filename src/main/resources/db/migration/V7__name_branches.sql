-- The owner named the two branches (2026-12-05): the first is in Aklan, the second in Antique.
-- V2 seeded them as the placeholders 'Branch 1' and 'Branch 2'. Rename only rows that still carry a placeholder name,
-- and only when the new name is free (branch.name is unique), so a database where the owner already renamed a branch
-- through PATCH /api/branches/{id} is left exactly as it is.
update branch set name = 'Aklan Branch'
 where name = 'Branch 1' and not exists (select 1 from branch where name = 'Aklan Branch');

update branch set name = 'Antique Branch'
 where name = 'Branch 2' and not exists (select 1 from branch where name = 'Antique Branch');

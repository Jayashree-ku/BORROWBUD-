-- BORROWBUD: 0004_seed_reference.sql
-- Reference lookup data (safe for production and development)

insert into branches (code, name) values
  ('CSE', 'Computer Science & Engineering'),
  ('ISE', 'Information Science & Engineering'),
  ('AI&ML', 'Artificial Intelligence & Machine Learning'),
  ('DS', 'Data Science'),
  ('ECE', 'Electronics & Communication Engineering'),
  ('EEE', 'Electrical & Electronics Engineering'),
  ('ME', 'Mechanical Engineering'),
  ('CE', 'Civil Engineering')
on conflict (code) do update set name = excluded.name;

insert into categories (name, slug) values
  ('Textbooks', 'textbooks'),
  ('Reference Books', 'reference-books'),
  ('Calculators', 'calculators'),
  ('Stationery', 'stationery'),
  ('Drawing Instruments', 'drawing-instruments'),
  ('Lab Equipment', 'lab-equipment'),
  ('Electronics Components', 'electronics-components'),
  ('Other Academic Resources', 'other-academic-resources')
on conflict (slug) do update set name = excluded.name;

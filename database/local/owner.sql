-- Runs once, when the local server is created. The owner has the powers it has
-- on Neon and no more, so that nothing here can depend on being a superuser.
create role lamma_owner login createrole createdb bypassrls password 'local-only';
create database lamma owner lamma_owner;

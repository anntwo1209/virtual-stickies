-- Virtual Stickies. Tables are closed to the public key; all access goes through
-- the functions below, so a person needs a board's link (its random id) to reach it.
create table public.vs_boards (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  created_at timestamptz not null default now(),
  creator_hash bytea -- empty for boards made before creators were recorded
);
create table public.vs_sections (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.vs_boards on delete cascade,
  title text not null check (char_length(title) between 1 and 40),
  pos int not null
);
create table public.vs_notes (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.vs_boards on delete cascade,
  section_id uuid not null references public.vs_sections on delete cascade,
  group_id uuid,
  body text not null check (char_length(body) between 1 and 280),
  color text not null check (color in ('marigold','tint','white','grey')),
  pos double precision not null,
  author_hash bytea not null
);
create table public.vs_votes (
  note_id uuid not null references public.vs_notes on delete cascade,
  voter_hash bytea not null,
  primary key (note_id, voter_hash)
);
create index on public.vs_sections (board_id);
create index on public.vs_notes (board_id);
create index on public.vs_notes (section_id);

alter table public.vs_boards enable row level security;
alter table public.vs_sections enable row level security;
alter table public.vs_notes enable row level security;
alter table public.vs_votes enable row level security;
revoke all on public.vs_boards, public.vs_sections, public.vs_notes, public.vs_votes from anon, authenticated;

create function public.vs_hash(p_token text) returns bytea
language plpgsql immutable set search_path = '' as $$
begin
  if p_token is null or char_length(p_token) < 16 then raise exception 'bad token'; end if;
  return sha256(convert_to(p_token, 'utf8'));
end $$;

-- How long boards are kept. This is the only place the period is set.
create function public.vs_expires(p_created timestamptz) returns timestamptz
language sql stable set search_path = '' as $$ select p_created + interval '90 days' $$;

create function public.vs_create_board(p_title text, p_sections text[], p_token text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  if coalesce(cardinality(p_sections), 0) not between 1 and 10 then raise exception 'a board needs 1 to 10 sections'; end if;
  insert into public.vs_boards (title, creator_hash)
    values (btrim(p_title), case when p_token is not null then public.vs_hash(p_token) end) returning id into b;
  insert into public.vs_sections (board_id, title, pos)
    select b, btrim(t), n from unnest(p_sections) with ordinality as s(t, n);
  return b;
end $$;

create function public.vs_get_board(p_board uuid, p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', b.id, 'title', b.title,
    'mine', coalesce(b.creator_hash = public.vs_hash(p_token), false),
    'expires', public.vs_expires(b.created_at),
    'sections', (select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title) order by s.pos)
                 from public.vs_sections s where s.board_id = b.id),
    'notes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', n.id, 'section', n.section_id, 'group', n.group_id, 'body', n.body, 'color', n.color, 'pos', n.pos,
        'mine', n.author_hash = public.vs_hash(p_token),
        'votes', (select count(*) from public.vs_votes v where v.note_id = n.id),
        'voted', exists (select 1 from public.vs_votes v where v.note_id = n.id and v.voter_hash = public.vs_hash(p_token))
      ) order by n.pos) from public.vs_notes n where n.board_id = b.id), '[]'::jsonb))
  from public.vs_boards b where b.id = p_board and public.vs_expires(b.created_at) > now()
$$;

create function public.vs_add_note(p_board uuid, p_section uuid, p_body text, p_color text, p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  perform 1 from public.vs_boards where id = p_board for update;
  if not exists (select 1 from public.vs_sections where id = p_section and board_id = p_board) then raise exception 'no such section'; end if;
  if (select count(*) from public.vs_notes where board_id = p_board) >= 500 then raise exception 'this board is full (500 notes)'; end if;
  insert into public.vs_notes (board_id, section_id, body, color, pos, author_hash)
    values (p_board, p_section, btrim(p_body), p_color,
      coalesce((select max(pos) from public.vs_notes where board_id = p_board), 0) + 1, public.vs_hash(p_token))
    returning id into r;
  return r;
end $$;

-- Only the author can change the words; anyone on the board can recolour.
create function public.vs_edit_note(p_board uuid, p_note uuid, p_body text, p_color text, p_token text) returns void
language sql security definer set search_path = '' as $$
  update public.vs_notes set color = p_color,
    body = case when author_hash = public.vs_hash(p_token) then btrim(p_body) else body end
  where id = p_note and board_id = p_board
$$;

-- p_with groups the note with another one; without it the note leaves any group.
create function public.vs_move_note(p_board uuid, p_note uuid, p_section uuid, p_pos double precision, p_with uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.vs_notes; g uuid;
begin
  if p_with is not null and p_with <> p_note then
    select * into t from public.vs_notes where id = p_with and board_id = p_board for update;
    if not found then return; end if;
    g := coalesce(t.group_id, gen_random_uuid());
    update public.vs_notes set group_id = g where id = t.id;
    update public.vs_notes set group_id = g, section_id = t.section_id, pos = t.pos + 0.001
      where id = p_note and board_id = p_board;
  else
    if not exists (select 1 from public.vs_sections where id = p_section and board_id = p_board) then raise exception 'no such section'; end if;
    update public.vs_notes set group_id = null, section_id = p_section, pos = p_pos where id = p_note and board_id = p_board;
  end if;
end $$;

create function public.vs_vote(p_board uuid, p_note uuid, p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.vs_notes where id = p_note and board_id = p_board) then return; end if;
  delete from public.vs_votes where note_id = p_note and voter_hash = public.vs_hash(p_token);
  if not found then
    insert into public.vs_votes values (p_note, public.vs_hash(p_token)) on conflict do nothing;
  end if;
end $$;

create function public.vs_delete_note(p_board uuid, p_note uuid, p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.vs_notes where id = p_note and board_id = p_board and author_hash = public.vs_hash(p_token)
$$;

-- Only the browser that created a board can delete it. Returns false otherwise.
create function public.vs_delete_board(p_board uuid, p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.vs_boards where id = p_board and creator_hash = public.vs_hash(p_token);
  return found;
end $$;

revoke execute on function public.vs_hash(text), public.vs_expires(timestamptz) from public, anon, authenticated;
revoke execute on function public.vs_create_board(text, text[], text), public.vs_get_board(uuid, text),
  public.vs_add_note(uuid, uuid, text, text, text), public.vs_edit_note(uuid, uuid, text, text, text),
  public.vs_move_note(uuid, uuid, uuid, double precision, uuid), public.vs_vote(uuid, uuid, text),
  public.vs_delete_note(uuid, uuid, text), public.vs_delete_board(uuid, text) from public;
grant execute on function public.vs_create_board(text, text[], text), public.vs_get_board(uuid, text),
  public.vs_add_note(uuid, uuid, text, text, text), public.vs_edit_note(uuid, uuid, text, text, text),
  public.vs_move_note(uuid, uuid, uuid, double precision, uuid), public.vs_vote(uuid, uuid, text),
  public.vs_delete_note(uuid, uuid, text), public.vs_delete_board(uuid, text) to anon, authenticated;

-- Every day at 19:00 UTC (3am in Singapore), delete boards past their date. Sections, notes and votes go with them.
create extension if not exists pg_cron;
select cron.schedule('vs-delete-old-boards', '0 19 * * *',
  $$delete from public.vs_boards where public.vs_expires(created_at) <= now()$$);

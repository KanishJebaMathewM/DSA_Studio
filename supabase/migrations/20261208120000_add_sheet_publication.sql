-- Publish a draft and rotate the bearer link in one transaction.
create function public.publish_sheet_link(
    p_sheet_id uuid, p_expected_updated_at timestamptz, p_token_hash text
)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
    stamp timestamptz;
begin
    update public.sheets
    set status = 'published',
        published_at = now(),
        published_content = jsonb_build_object(
            'title', title,
            'description', coalesce(description, ''),
            'problemIds', draft_content -> 'problemIds'
        )
    where id = p_sheet_id
      and owner_id = (select auth.uid())
      and updated_at = p_expected_updated_at
      and jsonb_typeof(draft_content -> 'problemIds') = 'array'
      and draft_content -> 'problemIds' <> '[]'::jsonb
    returning updated_at into stamp;

    if not found then
        raise exception 'Sheet changed, was not found, or has no problems.';
    end if;

    update public.sheet_share_links
    set revoked_at = now()
    where sheet_id = p_sheet_id and revoked_at is null;

    insert into public.sheet_share_links (sheet_id, token_hash)
    values (p_sheet_id, p_token_hash);

    return stamp;
end;
$$;

create function public.revoke_sheet_link(p_sheet_id uuid, p_expected_updated_at timestamptz)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
    stamp timestamptz;
begin
    update public.sheets
    set status = 'draft', published_content = null, published_at = null
    where id = p_sheet_id
      and owner_id = (select auth.uid())
      and updated_at = p_expected_updated_at
    returning updated_at into stamp;

    if not found then
        raise exception 'Sheet changed or was not found.';
    end if;

    update public.sheet_share_links
    set revoked_at = now()
    where sheet_id = p_sheet_id and revoked_at is null;

    return stamp;
end;
$$;

-- The public role can ask for exactly one snapshot by presenting a valid raw token.
-- It never reads either table directly, and a stored hash cannot substitute for the token.
create function public.read_shared_sheet(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
    select s.published_content
    from public.sheet_share_links as link
    join public.sheets as s on s.id = link.sheet_id
    where length(p_token) between 50 and 96
      and p_token ~ '^[a-z0-9]+(-[a-z0-9]+)*-[a-f0-9]{48}$'
      and link.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
      and link.revoked_at is null
      and (link.expires_at is null or link.expires_at > now())
      and s.status = 'published';
$$;

revoke all on function public.publish_sheet_link(uuid, timestamptz, text) from public, anon;
revoke all on function public.revoke_sheet_link(uuid, timestamptz) from public, anon;
revoke all on function public.read_shared_sheet(text) from public;
grant execute on function public.publish_sheet_link(uuid, timestamptz, text) to authenticated;
grant execute on function public.revoke_sheet_link(uuid, timestamptz) to authenticated;
grant execute on function public.read_shared_sheet(text) to anon, authenticated;

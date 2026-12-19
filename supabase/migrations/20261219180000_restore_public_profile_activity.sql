grant execute on function public.read_profile_page(text) to anon, authenticated;

notify pgrst, 'reload schema';

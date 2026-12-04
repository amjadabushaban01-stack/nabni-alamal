-- The caller is checked against hope_staff inside the function. Aggregate across staff without granting direct staff-directory access.
alter function public.hope_management_summary(date,date) security definer;
